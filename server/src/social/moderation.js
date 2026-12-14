// Melden, Blockieren und Betreiber-Moderation (Spec 2026-12-14-sichtbarkeit).
const db = require('../db/index');
const profiles = require('./publicProfile');

const REASONS = ['spam', 'beleidigung', 'falsche_angaben', 'sonstiges'];
const KINDS = ['profile', 'project'];
const MAX_REPORTS_PER_DAY = 10;
const DAY = 86_400_000;

class ModerationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function report(userId, kind, targetId, reason, now = Date.now()) {
  if (!KINDS.includes(kind) || !REASONS.includes(reason)) throw new ModerationError('Ungültige Meldung.');
  if (kind === 'profile' ? !profiles.userIdOfPublicId(targetId) : !/^\d{1,9}$/.test(targetId) || !require('../projects/service').visibleTo(userId, Number(targetId))) throw new ModerationError('Nicht gefunden', 404);
  const recent = db.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter_user_id = ? AND created_at > ?').get(userId, now - DAY).n;
  if (recent >= MAX_REPORTS_PER_DAY) throw new ModerationError('Heute sind schon viele Meldungen eingegangen. Bitte morgen wieder.', 429);
  // doppelte Meldung derselben Person zum selben Ziel bleibt folgenlos (kein Hinweis darauf, was schon gemeldet wurde)
  db.prepare('INSERT OR IGNORE INTO reports (reporter_user_id, target_kind, target_id, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(userId, kind, targetId, reason, now);
  return { ok: true };
}

function block(userId, publicId, now = Date.now()) {
  const target = profiles.userIdOfPublicId(publicId);
  if (!target) throw new ModerationError('Nicht gefunden', 404);
  if (target === userId) throw new ModerationError('Du kannst dich nicht selbst blockieren.');
  db.prepare('INSERT OR IGNORE INTO blocks (user_id, blocked_user_id, created_at) VALUES (?, ?, ?)').run(userId, target, now);
  return { ok: true };
}

function unblock(userId, publicId) {
  const target = profiles.userIdOfPublicId(publicId);
  if (target) db.prepare('DELETE FROM blocks WHERE user_id = ? AND blocked_user_id = ?').run(userId, target);
  return { ok: true };
}

const listBlocks = (userId) =>
  db
    .prepare('SELECT p.public_id AS publicId, p.display_name AS displayName FROM blocks b JOIN public_profiles p ON p.user_id = b.blocked_user_id WHERE b.user_id = ? ORDER BY b.created_at DESC')
    .all(userId);

// Betreiber
const listReports = () =>
  db
    .prepare(
      `SELECT r.id, r.target_kind AS kind, r.target_id AS targetId, r.reason, r.created_at AS createdAt, r.handled_at AS handledAt,
         COALESCE(p.display_name, pr.title) AS displayName, COALESCE(p.hidden_by_admin, pr.hidden_by_admin, 0) AS hidden,
         (SELECT COUNT(*) FROM reports r2 WHERE r2.target_kind = r.target_kind AND r2.target_id = r.target_id) AS total
       FROM reports r LEFT JOIN public_profiles p ON r.target_kind = 'profile' AND p.public_id = r.target_id LEFT JOIN projects pr ON r.target_kind = 'project' AND CAST(pr.id AS TEXT) = r.target_id ORDER BY r.handled_at IS NOT NULL, r.id DESC LIMIT 300`,
    )
    .all();
const handleReport = (id) => db.prepare('UPDATE reports SET handled_at = ? WHERE id = ? AND handled_at IS NULL').run(Date.now(), id).changes === 1;
function setHidden(publicId, hidden) {
  return db.prepare('UPDATE public_profiles SET hidden_by_admin = ? WHERE public_id = ?').run(hidden ? 1 : 0, String(publicId)).changes === 1;
}

module.exports = { report, block, unblock, listBlocks, listReports, handleReport, setHidden, ModerationError, REASONS };
