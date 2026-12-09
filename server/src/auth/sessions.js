// Sitzungen (Spec 2026-12-08-konten, B7, B23): zufällige Kennung im Cookie, in der Datenbank nur der Hash.
const db = require('../db/index');
const { randomToken, hashToken } = require('./crypto');
const { deviceClass } = require('../stats/device');
const { truncIp } = require('./securityLog');

const DAY = 86_400_000;
const IDLE_MS = 30 * DAY;
const ABSOLUTE_MS = 90 * DAY;
const TOUCH_EVERY_MS = 3_600_000;
const NON_PERSISTENT_MS = DAY; // ohne "Auf diesem Gerät merken" gilt die Sitzung auch serverseitig nur 24 Stunden

function create(userId, { persistent = true, userAgent = '', ip = '', now = Date.now() } = {}) {
  const token = randomToken(32);
  db.prepare(
    'INSERT INTO sessions (id_hash, user_id, created_at, last_seen_at, expires_at, persistent, device, ip_trunc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(hashToken('session', token), userId, now, now, now + (persistent ? ABSOLUTE_MS : NON_PERSISTENT_MS), persistent ? 1 : 0, deviceClass(userAgent), truncIp(ip));
  return { token, persistent, maxAgeSeconds: persistent ? Math.floor(ABSOLUTE_MS / 1000) : undefined };
}

// Liefert die Nutzerzeile einer aktiven Sitzung oder null; abgelaufene Sitzungen werden dabei gelöscht
function find(token, now = Date.now()) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 100) return null;
  const idHash = hashToken('session', token);
  const row = db
    .prepare(
      `SELECT s.id_hash, s.last_seen_at, s.expires_at, u.id AS user_id, u.status, u.origin_label, u.created_at, u.last_login_at, u.email_enc
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?`,
    )
    .get(idHash);
  if (!row) return null;
  if (row.expires_at <= now || row.last_seen_at + IDLE_MS <= now || row.status !== 'active') {
    db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(idHash);
    return null;
  }
  if (now - row.last_seen_at > TOUCH_EVERY_MS) db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?').run(now, idHash);
  return { userId: row.user_id, originLabel: row.origin_label, createdAt: row.created_at, lastLoginAt: row.last_login_at, emailEnc: row.email_enc };
}

const destroy = (token) => db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(hashToken('session', String(token))).changes;
const destroyAll = (userId) => db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId).changes;
const listForUser = (userId) =>
  db.prepare('SELECT created_at, last_seen_at, expires_at, device, ip_trunc FROM sessions WHERE user_id = ? ORDER BY created_at DESC').all(userId);

module.exports = { create, find, destroy, destroyAll, listForUser, IDLE_MS, ABSOLUTE_MS };
