// Vorstellen („Intro“), Spec 2026-12-15-netzwerk-zielbild, Abschnitt 7c: A stellt zwei eigene Kontakte B und C einander vor.
// Ohne Chat: feste Gründe, ein kurzer Satz, beide müssen annehmen. Ablehnen bleibt für die anderen unsichtbar.
const db = require('../db/index');
const ledger = require('../xp/ledger');
const { encryptField, decryptField } = require('../auth/crypto');
const connections = require('./connections');
const notes = require('./notes');
const profiles = require('./publicProfile');
const { SocialError } = require('./attendees');

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const TTL = 14 * DAY;
const MAX_PER_WEEK = 5;
const MAX_OPEN = 20;
const MAX_INTRO_XP_PER_WEEK = 10;
const NOTE_MAX = 140;
const REASONS = ['ziel', 'branche', 'event', 'projekt'];
const ctx = (introducerId, a, b) => `intro-note:${introducerId}:${a}:${b}`;
const gone = () => new SocialError('Vorstellung nicht möglich', 404);
const pair = (x, y) => (x < y ? [x, y] : [y, x]);

const isConnected = (x, y) => {
  const [a, b] = pair(x, y);
  return db.prepare("SELECT 1 FROM connections WHERE user_a = ? AND user_b = ? AND status = 'confirmed'").get(a, b) !== undefined;
};
const anyRow = (x, y) => {
  const [a, b] = pair(x, y);
  return db.prepare('SELECT status FROM connections WHERE user_a = ? AND user_b = ?').get(a, b);
};
const publicOf = (userId) => db.prepare('SELECT public_id, display_name FROM public_profiles WHERE user_id = ?').get(userId);

function create(introducerId, publicIdA, publicIdB, input = {}, now = Date.now()) {
  const a0 = profiles.userIdOfPublicId(publicIdA);
  const b0 = profiles.userIdOfPublicId(publicIdB);
  if (!a0 || !b0 || a0 === b0 || a0 === introducerId || b0 === introducerId) throw gone();
  if (!REASONS.includes(input.reason)) throw new SocialError('Bitte einen Grund auswählen.');
  const note = notes.clean(input.note ?? '', NOTE_MAX);
  // Beide müssen mit mir verbunden und für mich sichtbar sein; zwischen den beiden darf nichts blockiert sein
  for (const [id, pub] of [[a0, publicIdA], [b0, publicIdB]]) {
    if (!isConnected(introducerId, id) || !profiles.viewByPublicId(introducerId, pub)) throw gone();
  }
  if (profiles.isBlocked(a0, b0)) throw gone();
  const existing = anyRow(a0, b0);
  if (existing?.status === 'confirmed') throw new SocialError('Die beiden sind schon vernetzt.', 409);
  if (existing) throw gone(); // offene oder abgelehnte Anfrage: kein Hinweis darauf, was es ist
  const [a, b] = pair(a0, b0);
  return db.transaction(() => {
    if (db.prepare("SELECT COUNT(*) AS n FROM introductions WHERE introducer_id = ? AND created_at >= ?").get(introducerId, now - WEEK).n >= MAX_PER_WEEK)
      throw new SocialError(`Höchstens ${MAX_PER_WEEK} Vorstellungen je Woche.`, 429);
    if (db.prepare("SELECT COUNT(*) AS n FROM introductions WHERE introducer_id = ? AND status = 'pending' AND created_at >= ?").get(introducerId, now - TTL).n >= MAX_OPEN)
      throw new SocialError('Zu viele offene Vorstellungen. Warte, bis jemand antwortet.', 429);
    if (db.prepare("SELECT 1 FROM introductions WHERE user_a = ? AND user_b = ? AND status = 'pending' AND created_at >= ?").get(a, b, now - TTL))
      throw new SocialError('Für die beiden läuft schon eine Vorstellung.', 409);
    try {
      db.prepare('INSERT INTO introductions (introducer_id, user_a, user_b, reason, note_enc, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
        introducerId, a, b, input.reason, note ? encryptField(note, ctx(introducerId, a, b)) : null, now);
    } catch (e) {
      if (String(e.message).includes('UNIQUE')) throw new SocialError('Du hast die beiden schon einmal vorgestellt.', 409);
      throw e;
    }
    return { status: 'pending' };
  })();
}

// Offene Vorstellungen an mich; Gegenüber nur, wenn es für mich sichtbar ist
function listFor(userId, now = Date.now()) {
  const rows = db
    .prepare(
      `SELECT * FROM introductions WHERE status = 'pending' AND created_at >= ? AND ((user_a = ? AND resp_a IS NULL) OR (user_b = ? AND resp_b IS NULL))
       ORDER BY id DESC LIMIT 50`,
    )
    .all(now - TTL, userId, userId);
  const items = [];
  for (const r of rows) {
    const otherId = r.user_a === userId ? r.user_b : r.user_a;
    const other = publicOf(otherId);
    const introducer = publicOf(r.introducer_id);
    if (!other || !introducer || !profiles.viewByPublicId(userId, other.public_id)) continue;
    items.push({
      id: r.id,
      reason: r.reason,
      note: r.note_enc ? decryptField(r.note_enc, ctx(r.introducer_id, r.user_a, r.user_b)) : '',
      introducer: { publicId: introducer.public_id, displayName: introducer.display_name },
      other: { publicId: other.public_id, displayName: other.display_name, level: ledger.summary(otherId).level },
      createdAt: r.created_at,
    });
  }
  return { items };
}

const countFor = (userId, now = Date.now()) => listFor(userId, now).items.length;

function respond(userId, id, accept, now = Date.now()) {
  return db.transaction(() => {
    const r = db.prepare("SELECT * FROM introductions WHERE id = ? AND status = 'pending' AND created_at >= ?").get(id, now - TTL);
    if (!r || (r.user_a !== userId && r.user_b !== userId)) throw gone();
    const mine = r.user_a === userId ? 'resp_a' : 'resp_b';
    if (r[mine]) throw gone();
    const otherId = r.user_a === userId ? r.user_b : r.user_a;
    const other = publicOf(otherId);
    if (!other || !profiles.viewByPublicId(userId, other.public_id)) throw gone();
    if (!accept) {
      db.prepare("UPDATE introductions SET status = 'declined', done_at = ?, " + mine + " = 'no' WHERE id = ?").run(now, id);
      return { status: 'declined' };
    }
    db.prepare(`UPDATE introductions SET ${mine} = 'yes' WHERE id = ?`).run(id);
    const theirs = r.user_a === userId ? r.resp_b : r.resp_a;
    if (theirs !== 'yes') return { status: 'waiting' };
    // Beide haben angenommen: verbinden (normale XP-Regeln), Herkunftsnotiz für beide, +2 XP für die vorstellende Person
    const awarded = connections.connectDirect(otherId, userId, now); // gibt die XP der annehmenden (zweiten) Seite zurück
    const intro = publicOf(r.introducer_id);
    for (const [u, o] of [[r.user_a, r.user_b], [r.user_b, r.user_a]]) notes.setDefault(u, o, `Vorgestellt von ${intro?.display_name ?? 'einem Kontakt'}`.slice(0, 60), now);
    let bonus = 0;
    if (ledger.sinceKind(r.introducer_id, 'intro_made', now - WEEK) < MAX_INTRO_XP_PER_WEEK) bonus = ledger.award(r.introducer_id, 'intro_made', `intro:${id}`, now);
    db.prepare("UPDATE introductions SET status = 'done', done_at = ? WHERE id = ?").run(now, id);
    return { status: 'connected', awarded, introducerAwarded: bonus };
  })();
}

module.exports = { create, listFor, countFor, respond, REASONS, MAX_PER_WEEK, NOTE_MAX };
