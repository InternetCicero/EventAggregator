// Bereinigung und Aufbewahrung (Spec 2026-12-08-konten: AC-19) sowie Quelltext-Prüfungen (AC-16).
process.env.EVENTS_DB_PATH = ':memory:';
const { outbox, mailer } = require('./helpers/authHarness');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../src/db/index');
const users = require('../src/auth/users');
const sessions = require('../src/auth/sessions');
const accessCodes = require('../src/auth/accessCodes');
const { runCleanup } = require('../src/auth/cleanup');
const { logSecurity } = require('../src/auth/securityLog');

const DAY = 86_400_000;

test('AC-19: abgelaufene Daten werden gelöscht, frische bleiben', () => {
  const now = Date.now();
  const code = accessCodes.createCode({ label: 'Cleanup' });
  const row = accessCodes.findUsable(code.code);
  const pendingOld = users.createPending({ email: 'alt@example.org', code: row, consentAt: now - 2 * DAY, now: now - 2 * DAY });
  const pendingNew = users.createPending({ email: 'neu@example.org', code: row, consentAt: now, now });
  const active = users.createPending({ email: 'aktiv@example.org', code: row, consentAt: now, now });
  db.prepare("UPDATE users SET status = 'active', activated_at = ?, last_login_at = ? WHERE id = ?").run(now, now, active);
  sessions.create(active, { now: now - 100 * DAY });
  const fresh = sessions.create(active, { now });
  db.prepare("INSERT INTO login_challenges (email_enc, email_hmac, purpose, code_hash, request_id_hash, created_at, expires_at) VALUES ('x', 'h1', 'login', 'c', 'r1', ?, ?)").run(now - DAY, now - DAY + 600_000);
  logSecurity('login_ok', { now: now - 100 * DAY });
  logSecurity('login_ok', { now });

  const r = runCleanup(now);
  assert.equal(r.pending, 1);
  assert.equal(users.getById(pendingOld), undefined);
  assert.ok(users.getById(pendingNew), 'unbestätigte Registrierung unter 24 Stunden bleibt');
  assert.equal(r.challenges, 1);
  assert.equal(r.sessions, 1);
  assert.ok(sessions.find(fresh.token, now));
  assert.equal(r.log, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM security_log').get().n >= 1, true);
});

test('AC-19: inaktive Konten werden nach 23 Monaten einmal gewarnt und nach 24 Monaten gelöscht', async () => {
  const now = Date.now();
  const code = accessCodes.findUsable(accessCodes.createCode({ label: 'Inaktiv' }).code);
  const id = users.createPending({ email: 'schlaefer@example.org', code, consentAt: now, now });
  db.prepare("UPDATE users SET status = 'active', activated_at = ?, last_login_at = ? WHERE id = ?").run(now - 705 * DAY, now - 705 * DAY, id);
  const before = outbox.length;
  assert.equal(runCleanup(now).inactiveWarned, 1);
  await mailer.idle();
  assert.equal(outbox.length, before + 1);
  assert.equal(outbox[before].to, 'schlaefer@example.org');
  assert.equal(runCleanup(now).inactiveWarned, 0, 'nur einmal');
  assert.ok(users.getById(id));
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now - 740 * DAY, id);
  assert.equal(runCleanup(now).inactiveDeleted, 1);
  assert.equal(users.getById(id), undefined);
});

test('AC-19: kann die Warnung nicht versendet werden (Obergrenze), wird das Konto nicht als gewarnt vermerkt', async () => {
  const now = Date.now();
  const code = accessCodes.findUsable(accessCodes.createCode({ label: 'Warnung' }).code);
  const id = users.createPending({ email: 'warnung@example.org', code, consentAt: now, now });
  db.prepare("UPDATE users SET status = 'active', activated_at = ?, last_login_at = ? WHERE id = ?").run(now - 710 * DAY, now - 710 * DAY, id);
  mailer.configureForTests({ cap: 1 });
  mailer.sendInactivityWarning('x@example.org'); // verbraucht die Obergrenze
  const r = runCleanup(now);
  assert.equal(r.inactiveWarned, 0);
  assert.equal(db.prepare('SELECT inactive_warned_at FROM users WHERE id = ?').get(id).inactive_warned_at, null);
  mailer.configureForTests({ cap: 200 });
  await mailer.idle();
  assert.equal(runCleanup(now).inactiveWarned, 1, 'am nächsten Tag klappt es');
});

// AC-16: Quelltext der Konten-Pfade enthält keine zusammengesetzten SQL-Zeichenketten
const SRC = path.join(__dirname, '..', 'src');
const files = [
  ...fs.readdirSync(path.join(SRC, 'auth')).map((f) => path.join(SRC, 'auth', f)),
  path.join(SRC, 'mail', 'mailer.js'),
  path.join(SRC, 'routes', 'auth.js'),
  path.join(SRC, 'routes', 'userData.js'),
  path.join(SRC, 'routes', 'adminAccess.js'),
];

test('AC-16: SQL in den Konten-Pfaden nur mit gebundenen Parametern', () => {
  const offenders = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\.(?:prepare|exec)\(\s*([`'"])([\s\S]*?)\1/g)) {
      const sql = m[2];
      if (m[1] === '`' && /\$\{/.test(sql) && !/\$\{lastSeen\}/.test(sql)) offenders.push(`${path.basename(file)}: ${sql.slice(0, 60)}`);
    }
    if (/\.(?:prepare|exec)\(\s*(?:'[^']*'|"[^"]*"|`[^`]*`|\w+)\s*\+/.test(text)) offenders.push(`${path.basename(file)}: Verkettung mit +`);
  }
  assert.deepEqual(offenders, []);
});

test('B19: nichts Geheimes im Repository', () => {
  const example = fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8');
  for (const key of ['AUTH_PEPPER', 'DATA_KEY', 'SMTP_PASSWORD', 'SMTP_USER', 'SMTP_HOST', 'MAIL_FROM', 'ADMIN_PASSWORD']) {
    assert.match(example, new RegExp(`^${key}=\\s*$`, 'm'), `${key} muss leer sein`);
  }
  assert.match(example, /^AUTH_ENABLED=false$/m);
});
