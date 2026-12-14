// Sichtbarkeit je Mitglied (Vision Abschnitt 7): alles privat, bis das Mitglied etwas ausdrücklich freigibt.
const db = require('../db/index');

const FLAGS = ['showProfile', 'showAttendance', 'showLeaderboard'];
const COLS = { showProfile: 'show_profile', showAttendance: 'show_attendance', showLeaderboard: 'show_leaderboard' };

function get(userId) {
  const row = db.prepare('SELECT * FROM member_visibility WHERE user_id = ?').get(userId);
  const hasProfile = Boolean(db.prepare('SELECT 1 FROM public_profiles WHERE user_id = ?').get(userId));
  return {
    askedAt: row?.asked_at ?? null,
    showProfile: Boolean(row?.show_profile) && hasProfile,
    showAttendance: Boolean(row?.show_attendance) && hasProfile && Boolean(row?.show_profile),
    showLeaderboard: Boolean(row?.show_leaderboard) && hasProfile && Boolean(row?.show_profile),
    hasProfile,
  };
}

// Nur ein veröffentlichtes Profil kann sichtbar sein; Teilnahmen und Rangliste hängen am Profil
function set(userId, input, now = Date.now()) {
  const wanted = {};
  for (const f of FLAGS) wanted[f] = input?.[f] === true;
  const hasProfile = Boolean(db.prepare('SELECT 1 FROM public_profiles WHERE user_id = ?').get(userId));
  if (!hasProfile && FLAGS.some((f) => wanted[f])) {
    const err = new Error('Lege zuerst dein öffentliches Profil an.');
    err.status = 400;
    throw err;
  }
  if (!wanted.showProfile) {
    wanted.showAttendance = false;
    wanted.showLeaderboard = false;
  }
  db.prepare(
    `INSERT INTO member_visibility (user_id, asked_at, show_profile, show_attendance, show_leaderboard, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET asked_at = COALESCE(asked_at, excluded.asked_at), show_profile = excluded.show_profile,
       show_attendance = excluded.show_attendance, show_leaderboard = excluded.show_leaderboard, updated_at = excluded.updated_at`,
  ).run(userId, now, ...FLAGS.map((f) => (wanted[f] ? 1 : 0)), now);
  return get(userId);
}

// "Privat lassen" beim ersten Mal: merkt nur, dass gefragt wurde
function markAsked(userId, now = Date.now()) {
  db.prepare(
    `INSERT INTO member_visibility (user_id, asked_at, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET asked_at = COALESCE(asked_at, excluded.asked_at)`,
  ).run(userId, now, now);
  return get(userId);
}

// Ist dieses Mitglied für andere sichtbar? (Profil veröffentlicht, nicht vom Betreiber ausgeblendet)
const visibleProfileSql = `
  EXISTS (SELECT 1 FROM member_visibility v WHERE v.user_id = p.user_id AND v.show_profile = 1) AND p.hidden_by_admin = 0`;

module.exports = { get, set, markAsked, visibleProfileSql, COLS };
