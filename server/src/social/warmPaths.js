// Warme Wege (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 7d, Stufe J7): Ein Mitglied bittet einen gemeinsamen Kontakt,
// es einer erreichbaren Person vorzustellen. Der Weg wird bei jedem Aufruf berechnet, nichts über Wege wird gespeichert.
// Die Bitte selbst läuft danach als normales Vorstellen (introductions.js): die bittende Person gilt als schon zugestimmt.
const db = require('../db/index');
const { encryptField, decryptField } = require('../auth/crypto');
const ledger = require('../xp/ledger');
const connections = require('./connections');
const introductions = require('./introductions');
const network = require('./network');
const notes = require('./notes');
const profiles = require('./publicProfile');

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const TTL = 14 * DAY;
const MAX_PER_WEEK = 5;
const MAX_PATHS = 5;
const NOTE_MAX = 140;
const ctx = (v, b, t) => `intro-req-note:${v}:${b}:${t}`;
const pair = (x, y) => (x < y ? [x, y] : [y, x]);
const gone = () => new (require('./attendees').SocialError)('Vorstellung nicht möglich', 404);

// Erreichbar: Einstellung an, Profil veröffentlicht
const reachable = (userId) => {
  const row = db.prepare('SELECT n.reachable FROM member_network n JOIN member_visibility v ON v.user_id = n.user_id JOIN public_profiles p ON p.user_id = n.user_id WHERE n.user_id = ? AND v.show_profile = 1 AND p.hidden_by_admin = 0').get(userId);
  return Boolean(row?.reachable);
};
const publicOf = (userId) => db.prepare('SELECT public_id, display_name FROM public_profiles WHERE user_id = ?').get(userId);

function setReachable(userId, on, now = Date.now()) {
  if (on) {
    const ok = db.prepare('SELECT 1 FROM public_profiles p JOIN member_visibility v ON v.user_id = p.user_id WHERE p.user_id = ? AND v.show_profile = 1').get(userId);
    if (!ok) {
      const { SocialError } = require('./attendees');
      throw new SocialError('Veröffentliche zuerst dein Profil unter „Sichtbarkeit“.');
    }
  }
  network.upsert(userId, {}, now);
  db.prepare('UPDATE member_network SET reachable = ? WHERE user_id = ?').run(on ? 1 : 0, userId);
  return { reachable: Boolean(on) };
}

const confirmedContacts = (userId) =>
  db
    .prepare("SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END AS other FROM connections WHERE (user_a = ? OR user_b = ?) AND status = 'confirmed'")
    .all(userId, userId, userId)
    .map((r) => r.other);

// Gemeinsame Kontakte zwischen mir und der Zielperson, über die eine Vorstellung möglich ist
function pathsTo(viewerId, targetId) {
  if (viewerId === targetId || !reachable(viewerId) || !reachable(targetId)) return [];
  if (connections.stateWith(viewerId, targetId) !== 'none') return [];
  const theirs = new Set(confirmedContacts(targetId));
  const out = [];
  for (const b of confirmedContacts(viewerId)) {
    if (!theirs.has(b)) continue;
    const pub = publicOf(b);
    const seen = pub && profiles.viewByPublicId(viewerId, pub.public_id);
    const seenByTarget = pub && profiles.viewByPublicId(targetId, pub.public_id);
    if (!seen || !seenByTarget || profiles.isBlocked(b, targetId) || profiles.isBlocked(b, viewerId)) continue;
    out.push({ publicId: pub.public_id, displayName: pub.display_name });
    if (out.length >= MAX_PATHS) break;
  }
  return out;
}

function paths(viewerId, targetPublicId) {
  const t = profiles.userIdOfPublicId(targetPublicId);
  if (!t || !profiles.viewByPublicId(viewerId, targetPublicId)) return { items: [] };
  return { items: pathsTo(viewerId, t) };
}

function request(requesterId, introducerPublicId, targetPublicId, input = {}, now = Date.now()) {
  const t = profiles.userIdOfPublicId(targetPublicId);
  const b = profiles.userIdOfPublicId(introducerPublicId);
  if (!t || !b || !profiles.viewByPublicId(requesterId, targetPublicId)) throw gone();
  if (!introductions.REASONS.includes(input.reason)) throw new (require('./attendees').SocialError)('Bitte einen Grund auswählen.');
  const note = notes.clean(input.note ?? '', NOTE_MAX);
  if (!pathsTo(requesterId, t).some((p) => p.publicId === introducerPublicId)) throw gone();
  return db.transaction(() => {
    const { SocialError } = require('./attendees');
    if (db.prepare('SELECT COUNT(*) AS n FROM intro_requests WHERE requester_id = ? AND created_at >= ?').get(requesterId, now - WEEK).n >= MAX_PER_WEEK)
      throw new SocialError(`Höchstens ${MAX_PER_WEEK} Bitten je Woche.`, 429);
    if (db.prepare("SELECT 1 FROM intro_requests WHERE requester_id = ? AND target_id = ? AND status = 'pending' AND created_at >= ?").get(requesterId, t, now - TTL))
      throw new SocialError('Für diese Person läuft schon eine Bitte.', 409);
    db.prepare('INSERT INTO intro_requests (requester_id, introducer_id, target_id, reason, note_enc, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      requesterId, b, t, input.reason, note ? encryptField(note, ctx(requesterId, b, t)) : null, now);
    return { status: 'pending' };
  })();
}

function listFor(userId, now = Date.now()) {
  const rows = db.prepare("SELECT * FROM intro_requests WHERE introducer_id = ? AND status = 'pending' AND created_at >= ? ORDER BY id DESC LIMIT 50").all(userId, now - TTL);
  const items = [];
  for (const r of rows) {
    const who = publicOf(r.requester_id);
    const target = publicOf(r.target_id);
    if (!who || !target || !profiles.viewByPublicId(userId, who.public_id) || !profiles.viewByPublicId(userId, target.public_id)) continue;
    items.push({
      id: r.id,
      reason: r.reason,
      note: r.note_enc ? decryptField(r.note_enc, ctx(r.requester_id, r.introducer_id, r.target_id)) : '',
      requester: { publicId: who.public_id, displayName: who.display_name, level: ledger.summary(r.requester_id).level },
      target: { publicId: target.public_id, displayName: target.display_name, level: ledger.summary(r.target_id).level },
      createdAt: r.created_at,
    });
  }
  return { items };
}
const countFor = (userId, now = Date.now()) => listFor(userId, now).items.length;

function respond(userId, id, accept, now = Date.now()) {
  const r = db.prepare("SELECT * FROM intro_requests WHERE id = ? AND status = 'pending' AND created_at >= ?").get(id, now - TTL);
  if (!r || r.introducer_id !== userId) throw gone();
  if (!accept) {
    db.prepare("UPDATE intro_requests SET status = 'declined', done_at = ? WHERE id = ?").run(now, id);
    return { status: 'declined' };
  }
  const requester = publicOf(r.requester_id);
  const target = publicOf(r.target_id);
  if (!requester || !target) throw gone();
  const note = r.note_enc ? decryptField(r.note_enc, ctx(r.requester_id, r.introducer_id, r.target_id)) : '';
  return db.transaction(() => {
    // Ab hier gilt das normale Vorstellen; die bittende Person hat mit ihrer Bitte schon zugestimmt
    introductions.create(userId, requester.public_id, target.public_id, { reason: r.reason, note }, now);
    const [a, b] = pair(r.requester_id, r.target_id);
    db.prepare(`UPDATE introductions SET ${r.requester_id === a ? 'resp_a' : 'resp_b'} = 'yes' WHERE introducer_id = ? AND user_a = ? AND user_b = ? AND status = 'pending'`).run(userId, a, b);
    db.prepare("UPDATE intro_requests SET status = 'accepted', done_at = ? WHERE id = ?").run(now, id);
    return { status: 'accepted' };
  })();
}

module.exports = { setReachable, paths, pathsTo, request, listFor, countFor, respond, reachable, MAX_PER_WEEK };
