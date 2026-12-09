// Startprüfung und Aus-Schalter für Konten (Spec 2026-12-08-konten: AC-10).
process.env.EVENTS_DB_PATH = ':memory:';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const { assertAuthConfig } = require('../src/config/assertAuthConfig');

const good = {
  PUBLIC_ORIGIN: 'https://student.example.org',
  AUTH_ENABLED: 'true',
  AUTH_PEPPER: 'x'.repeat(40),
  DATA_KEY: Buffer.alloc(32, 1).toString('base64'),
  SMTP_HOST: 'smtp.example.org',
  SMTP_PORT: '587',
  SMTP_USER: 'u',
  SMTP_PASSWORD: 'p',
  MAIL_FROM: 'a@example.org',
};

test('assertAuthConfig: aus = keine Anforderungen, an = alles Pflicht', () => {
  assert.deepEqual(assertAuthConfig({}), []);
  assert.deepEqual(assertAuthConfig({ AUTH_ENABLED: 'false' }), []);
  assert.deepEqual(assertAuthConfig(good), []);
  for (const [key, bad, re] of [
    ['AUTH_PEPPER', 'kurz', /AUTH_PEPPER/],
    ['AUTH_PEPPER', undefined, /AUTH_PEPPER/],
    ['DATA_KEY', 'abc', /DATA_KEY/],
    ['DATA_KEY', Buffer.alloc(16, 1).toString('base64'), /DATA_KEY/],
    ['DATA_KEY', undefined, /DATA_KEY/],
    ['SMTP_HOST', undefined, /SMTP_HOST/],
    ['SMTP_PASSWORD', undefined, /SMTP_PASSWORD/],
    ['MAIL_FROM', undefined, /MAIL_FROM/],
    ['SMTP_PORT', '25', /gesperrt/],
    ['SMTP_PORT', 'abc', /SMTP_PORT/],
    ['PUBLIC_ORIGIN', 'http://unsicher.example', /PUBLIC_ORIGIN/],
    ['PUBLIC_ORIGIN', undefined, /PUBLIC_ORIGIN/],
    ['PUBLIC_ORIGIN', 'https://x.example/pfad', /PUBLIC_ORIGIN/],
  ]) {
    assert.throws(() => assertAuthConfig({ ...good, [key]: bad }), re, `${key}=${bad}`);
  }
  // Unsichere Cookies nur für lokale Entwicklung mit http://localhost
  assert.throws(() => assertAuthConfig({ ...good, AUTH_COOKIE_SECURE: 'off' }), /AUTH_COOKIE_SECURE/);
  const dev = { ...good, AUTH_COOKIE_SECURE: 'off', PUBLIC_ORIGIN: 'http://localhost:5173' };
  assert.equal(assertAuthConfig(dev).length, 1, 'Warnung in der Entwicklung');
  assert.throws(() => assertAuthConfig({ ...dev, PUBLIC_ORIGIN: 'http://beispiel.de' }), /PUBLIC_ORIGIN/);
});

const run = (env) =>
  spawnSync(process.execPath, [path.join(__dirname, '../src/index.js')], {
    env: { PATH: process.env.PATH, EVENTS_DB_PATH: ':memory:', PORT: '0', ADMIN_USER: 'admin', ADMIN_PASSWORD: 'geheim-und-lang-genug', ...env },
    encoding: 'utf8',
    timeout: 4_000,
    killSignal: 'SIGKILL',
    cwd: os.tmpdir(), // nicht server/: dort läge eine echte .env
  });

test('AC-10: echter Start bricht mit unvollständiger Konten-Konfiguration ab und nennt den Grund', () => {
  const r = run({ AUTH_ENABLED: 'true', SMTP_HOST: 'x' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /AUTH_PEPPER/);
  assert.match(r.stderr, /DATA_KEY/);
  assert.doesNotMatch(r.stderr, /SMTP_HOST/);
  const short = run({ ...good, AUTH_PEPPER: 'zu-kurz' });
  assert.equal(short.status, 1);
  assert.match(short.stderr, /AUTH_PEPPER/);
});

test('AC-10: ohne AUTH_ENABLED startet der Server wie bisher (läuft bis zum Zeitlimit)', () => {
  const r = run({});
  assert.equal(r.status, null, 'kein vorzeitiger Abbruch');
  assert.doesNotMatch(r.stderr, /Konten sind eingeschaltet/);
});

test('AC-10: mit vollständiger Konfiguration startet der Server ebenfalls', () => {
  const r = run(good);
  assert.equal(r.status, null);
  assert.doesNotMatch(r.stderr, /Konten sind eingeschaltet/);
});
