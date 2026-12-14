// "Wer ist dabei" und gegenseitige Bestätigung (Spec 2026-12-14-sichtbarkeit).
const db = require('../db/index');
const ledger = require('../xp/ledger');
const profiles = require('./publicProfile');

const WEEK = 7 * 86_400_000;
const MAX_CONFIRMS_PER_EVENT = 10;
const MAX_CONFIRM_XP_PER_WEEK = 10;
const PAGE = 50;
const MIN_COUNT_SHOWN = 3;

class SocialError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const myAttendance = (userId, eventId) => db.prepare('SELECT * FROM attendances WHERE user_id = ? AND event_id = ?').get(userId, eventId);

function list(viewerId, eventId) {
  const rows = db
    .prepare(
      `SELECT a.id AS attendance_id, a.status, a.user_id, p.public_id, p.display_name
       FROM attendances a
       JOIN public_profiles p ON p.user_id = a.user_id
       JOIN member_visibility v ON v.user_id = a.user_id
       WHERE a.event_id = ? AND v.show_profile = 1 AND v.show_attendance = 1 AND p.hidden_by_admin = 0 AND a.user_id <> ?
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ? AND b.blocked_user_id = a.user_id) OR (b.user_id = a.user_id AND b.blocked_user_id = ?))
       ORDER BY a.id LIMIT ?`,
    )
    .all(eventId, viewerId, viewerId, viewerId, PAGE);
  const mine = myAttendance(viewerId, eventId);
  const done = db.prepare('SELECT attendance_id FROM attendance_confirmations WHERE confirmer_user_id = ? AND event_id = ?').all(viewerId, eventId).map((r) => r.attendance_id);
  const canConfirmAny = mine?.status === 'attended' && done.length < MAX_CONFIRMS_PER_EVENT;
  return {
    members: rows.map((r) => ({
      publicId: r.public_id,
      displayName: r.display_name,
      status: r.status,
      confirmedByMe: done.includes(r.attendance_id),
      canConfirm: canConfirmAny && r.status === 'attended' && !done.includes(r.attendance_id),
    })),
    count: rows.length >= MIN_COUNT_SHOWN ? rows.length : null,
    mine: mine?.status ?? null,
  };
}

function confirm(viewerId, eventId, publicId, now = Date.now()) {
  const targetId = profiles.userIdOfPublicId(publicId);
  if (!targetId) throw new SocialError('Mitglied nicht gefunden', 404);
  if (targetId === viewerId) throw new SocialError('Die eigene Teilnahme kann nur ein anderes Mitglied bestätigen.');
  if (profiles.isBlocked(viewerId, targetId)) throw new SocialError('Mitglied nicht gefunden', 404);
  return db.transaction(() => {
    const target = db
      .prepare(
        `SELECT a.id, a.status FROM attendances a JOIN member_visibility v ON v.user_id = a.user_id JOIN public_profiles p ON p.user_id = a.user_id
         WHERE a.user_id = ? AND a.event_id = ? AND v.show_profile = 1 AND v.show_attendance = 1 AND p.hidden_by_admin = 0`,
      )
      .get(targetId, eventId);
    if (!target || target.status !== 'attended') throw new SocialError('Mitglied nicht gefunden', 404);
    const mine = myAttendance(viewerId, eventId);
    if (mine?.status !== 'attended') throw new SocialError('Nur wer selbst dabei war, kann die Teilnahme anderer bestätigen.');
    const used = db.prepare('SELECT COUNT(*) AS n FROM attendance_confirmations WHERE confirmer_user_id = ? AND event_id = ?').get(viewerId, eventId).n;
    if (used >= MAX_CONFIRMS_PER_EVENT) throw new SocialError(`Höchstens ${MAX_CONFIRMS_PER_EVENT} Bestätigungen je Event.`, 429);
    const inserted = db.prepare('INSERT OR IGNORE INTO attendance_confirmations (attendance_id, confirmer_user_id, event_id, created_at) VALUES (?, ?, ?, ?)').run(target.id, viewerId, eventId, now);
    if (!inserted.changes) throw new SocialError('Schon bestätigt.', 409);
    const toTarget = ledger.award(targetId, 'attend_confirmed', eventId, now);
    let toViewer = 0;
    if (ledger.sinceKind(viewerId, 'confirm_given', now - WEEK) < MAX_CONFIRM_XP_PER_WEEK) toViewer = ledger.award(viewerId, 'confirm_given', `${eventId}:${targetId}`, now);
    return { ok: true, awarded: toViewer, targetAwarded: toTarget };
  })();
}

module.exports = { list, confirm, SocialError, MAX_CONFIRMS_PER_EVENT };
