// Tägliche Bereinigung (Spec 2026-12-08-konten, AC-19): so wenig Daten wie nötig, so kurz wie möglich.
const db = require('../db/index');
const users = require('./users');
const mailer = require('../mail/mailer');

const DAY = 86_400_000;
const INACTIVE_DELETE_MS = 730 * DAY; // 24 Monate
const INACTIVE_WARN_MS = INACTIVE_DELETE_MS - 30 * DAY;

function runCleanup(now = Date.now()) {
  const out = {};
  // Die Adresse in Anfragen wird nach Ablauf (10 Minuten) entfernt; die Zeile mit Suchwert bleibt eine Stunde für die Drosselung
  db.prepare("UPDATE login_challenges SET email_enc = '' WHERE expires_at < ? AND email_enc <> ''").run(now);
  out.challenges = db.prepare('DELETE FROM login_challenges WHERE expires_at < ?').run(now - 3_600_000).changes;
  out.sessions = db.prepare('DELETE FROM sessions WHERE expires_at <= ? OR last_seen_at <= ?').run(now, now - 30 * DAY).changes;
  out.pending = db.prepare("DELETE FROM users WHERE status = 'pending' AND created_at < ?").run(now - DAY).changes;
  out.log = db.prepare('DELETE FROM security_log WHERE at < ?').run(now - 90 * DAY).changes;

  // Inaktive Konten: letzte Anmeldung (sonst Aktivierung) länger her als 24 Monate => löschen; ab 23 Monaten einmal warnen
  const lastSeen = 'COALESCE(last_login_at, activated_at, created_at)';
  const doomed = db.prepare(`SELECT id FROM users WHERE status IN ('active', 'disabled') AND ${lastSeen} < ?`).all(now - INACTIVE_DELETE_MS);
  for (const { id } of doomed) users.deleteUser(id);
  out.inactiveDeleted = doomed.length;

  out.inactiveWarned = 0;
  const toWarn = db
    .prepare(`SELECT * FROM users WHERE status = 'active' AND inactive_warned_at IS NULL AND ${lastSeen} < ? AND ${lastSeen} >= ?`)
    .all(now - INACTIVE_WARN_MS, now - INACTIVE_DELETE_MS);
  for (const user of toWarn) {
    // Nur als gewarnt vermerken, wenn die Mail wirklich angenommen wurde (sonst morgen erneut versuchen)
    if (mailer.sendInactivityWarning(users.emailOf(user), 30)) {
      db.prepare('UPDATE users SET inactive_warned_at = ? WHERE id = ?').run(now, user.id);
      out.inactiveWarned += 1;
    }
  }
  return out;
}

module.exports = { runCleanup };
