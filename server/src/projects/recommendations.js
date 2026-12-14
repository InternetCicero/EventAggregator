// Empfehlungen zwischen Beteiligten eines abgeschlossenen Projekts. Sichtbar erst nach Freigabe durch die empfohlene Person.
const db = require('../db/index');
const ledger = require('../xp/ledger');
const profiles = require('../social/publicProfile');
const projects = require('./service');
const { SocialError } = require('../social/attendees');
const { encryptField, decryptField } = require('../auth/crypto');
const { hasContactData, cleanText } = require('../lib/contactFilter');

const WEEK = 7 * 86_400_000;
const TEXT = [20, 600];
const MAX_PER_PROJECT = 5;
const MAX_GIVEN_XP_PER_WEEK = 10;

const bad = (m, status = 400) => new SocialError(m, status);
const ctx = (project, author, recipient) => `rec:${project}:${author}:${recipient}`;
const confirmed = (projectId, userId) => Boolean(db.prepare("SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ? AND status = 'accepted' AND completion_confirmed_at IS NOT NULL").get(projectId, userId));

function write(authorId, projectId, recipientPublicId, rawText, now = Date.now()) {
  const recipientId = profiles.userIdOfPublicId(recipientPublicId);
  const p = projects.projectRow(projectId);
  if (!recipientId || !p || p.status !== 'done' || p.hidden_by_admin) throw bad('Nicht gefunden', 404);
  if (recipientId === authorId) throw bad('Du kannst dich nicht selbst empfehlen.');
  if (profiles.isBlocked(authorId, recipientId) || !projects.isVisibleMember(recipientId)) throw bad('Nicht gefunden', 404);
  if (!confirmed(projectId, authorId) || !confirmed(projectId, recipientId)) throw bad('Empfehlungen gibt es nur zwischen Beteiligten, die den Abschluss bestätigt haben.', 403);
  const text = cleanText(rawText, TEXT[1] + 50);
  if (text.length < TEXT[0] || text.length > TEXT[1]) throw bad(`Der Text braucht ${TEXT[0]} bis ${TEXT[1]} Zeichen.`);
  if (hasContactData(text)) throw bad('Keine Links, E-Mail-Adressen oder Telefonnummern.');
  return db.transaction(() => {
    if (db.prepare("SELECT COUNT(*) AS n FROM recommendations WHERE project_id = ? AND author_id = ? AND status <> 'withdrawn'").get(projectId, authorId).n >= MAX_PER_PROJECT) throw bad('Du hast hier schon genug Empfehlungen geschrieben.', 429);
    const existing = db.prepare('SELECT id, status FROM recommendations WHERE project_id = ? AND author_id = ? AND recipient_id = ?').get(projectId, authorId, recipientId);
    if (existing && existing.status !== 'withdrawn') throw bad('Du hast diese Person hier schon empfohlen.', 409);
    const enc = encryptField(text, ctx(projectId, authorId, recipientId));
    if (existing) db.prepare("UPDATE recommendations SET text_enc = ?, status = 'pending', created_at = ?, approved_at = NULL WHERE id = ?").run(enc, now, existing.id);
    else db.prepare('INSERT INTO recommendations (project_id, author_id, recipient_id, text_enc, created_at) VALUES (?, ?, ?, ?, ?)').run(projectId, authorId, recipientId, enc, now);
    return { ok: true };
  })();
}

function read(row) {
  return decryptField(row.text_enc, ctx(row.project_id, row.author_id, row.recipient_id));
}

function list(userId) {
  const received = db
    .prepare("SELECT r.*, p.title, a.display_name AS author_name FROM recommendations r JOIN projects p ON p.id = r.project_id AND p.hidden_by_admin = 0 LEFT JOIN public_profiles a ON a.user_id = r.author_id AND a.hidden_by_admin = 0 AND EXISTS (SELECT 1 FROM member_visibility v WHERE v.user_id = a.user_id AND v.show_profile = 1) WHERE r.recipient_id = ? AND r.status IN ('pending','approved') ORDER BY r.id DESC LIMIT 100")
    .all(userId)
    .map((r) => ({ id: r.id, projectId: r.project_id, projectTitle: r.title, authorName: r.author_name ?? 'Mitglied', text: read(r), status: r.status }));
  const written = db
    .prepare("SELECT r.*, p.title, a.display_name AS recipient_name FROM recommendations r JOIN projects p ON p.id = r.project_id AND p.hidden_by_admin = 0 LEFT JOIN public_profiles a ON a.user_id = r.recipient_id AND a.hidden_by_admin = 0 AND EXISTS (SELECT 1 FROM member_visibility v WHERE v.user_id = a.user_id AND v.show_profile = 1) WHERE r.author_id = ? AND r.status <> 'withdrawn' ORDER BY r.id DESC LIMIT 100")
    .all(userId)
    .map((r) => ({ id: r.id, projectId: r.project_id, projectTitle: r.title, recipientName: r.recipient_name ?? 'Mitglied', text: read(r), status: r.status }));
  return { received, written };
}

function respond(userId, id, approve, now = Date.now()) {
  const r = db.prepare('SELECT * FROM recommendations WHERE id = ? AND recipient_id = ?').get(Number(id), userId);
  if (!r) throw bad('Nicht gefunden', 404);
  if (approve) {
    if (r.status !== 'pending') throw bad('Schon bearbeitet.', 409);
    return db.transaction(() => {
      db.prepare("UPDATE recommendations SET status = 'approved', approved_at = ? WHERE id = ?").run(now, r.id);
      ledger.award(userId, 'recommendation_received', r.id, now);
      if (ledger.sinceKind(r.author_id, 'recommendation_given', now - WEEK) < MAX_GIVEN_XP_PER_WEEK) ledger.award(r.author_id, 'recommendation_given', r.id, now);
      return { ok: true };
    })();
  }
  // Ablehnen (oder eine freigegebene wieder verbergen): nicht mehr sichtbar. Die XP-Buchungen bleiben (je Empfehlung einmalig), sonst ließe sich mit Zurückziehen und Neuschreiben XP erzeugen.
  if (!['pending', 'approved'].includes(r.status)) throw bad('Schon bearbeitet.', 409);
  db.transaction(() => {
    db.prepare("UPDATE recommendations SET status = 'declined' WHERE id = ?").run(r.id);
  })();
  return { ok: true };
}

function withdraw(userId, id) {
  const r = db.prepare('SELECT * FROM recommendations WHERE id = ? AND author_id = ?').get(Number(id), userId);
  if (!r || r.status === 'withdrawn') throw bad('Nicht gefunden', 404);
  db.transaction(() => {
    db.prepare("UPDATE recommendations SET status = 'withdrawn' WHERE id = ?").run(r.id);
  })();
  return { ok: true };
}

// Freigegebene Empfehlungen für das öffentliche Profil (nur von Autoren mit sichtbarem Profil)
function approvedFor(userId) {
  return db
    .prepare(
      `SELECT r.*, p.title, a.display_name AS author_name FROM recommendations r JOIN projects p ON p.id = r.project_id AND p.hidden_by_admin = 0
       JOIN public_profiles a ON a.user_id = r.author_id AND a.hidden_by_admin = 0
       JOIN member_visibility v ON v.user_id = r.author_id AND v.show_profile = 1
       WHERE r.recipient_id = ? AND r.status = 'approved' ORDER BY r.approved_at DESC LIMIT 10`,
    )
    .all(userId)
    .map((r) => ({ projectTitle: r.title, authorName: r.author_name, text: read(r) }));
}

// Möglichkeiten, jemanden zu empfehlen: Beteiligte desselben abgeschlossenen Projekts, die bestätigt haben
function candidates(userId, projectId) {
  const p = projects.projectRow(projectId);
  if (!p || p.status !== 'done' || !confirmed(projectId, userId)) return [];
  const given = new Set(db.prepare("SELECT recipient_id FROM recommendations WHERE project_id = ? AND author_id = ? AND status <> 'withdrawn'").all(projectId, userId).map((r) => r.recipient_id));
  return db
    .prepare("SELECT m.user_id, pp.public_id, pp.display_name FROM project_members m JOIN public_profiles pp ON pp.user_id = m.user_id WHERE m.project_id = ? AND m.user_id <> ? AND m.status = 'accepted' AND m.completion_confirmed_at IS NOT NULL")
    .all(projectId, userId)
    .filter((r) => !given.has(r.user_id) && !profiles.isBlocked(userId, r.user_id) && projects.isVisibleMember(r.user_id))
    .map((r) => ({ publicId: r.public_id, displayName: r.display_name }));
}

module.exports = { write, list, respond, withdraw, approvedFor, candidates, TEXT, MAX_PER_PROJECT };
