// Admin-Anmeldung (Spec 2026-12-07-security-haertung, F4: AC-9, AC-10).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'on';
process.env.ADMIN_USER = 'admin';
process.env.ADMIN_PASSWORD = 'ein-langes-passwort';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const app = require('../src/app');
const adminAuth = require('../src/middleware/adminAuth');
const { assertAdminConfig } = require('../src/config/assertAdminConfig');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const basic = (u, p) => ({ Authorization: `Basic ${Buffer.from(`${u}:${p}`).toString('base64')}` });
const get = (headers, ip) => fetch(`${base}/admin/stats`, { headers: { ...headers, 'x-forwarded-for': ip } });

test('richtige Zugangsdaten funktionieren, falsche und fehlende nicht', async () => {
  assert.equal((await get(basic('admin', 'ein-langes-passwort'), '198.51.100.1')).status, 200);
  assert.equal((await get(basic('admin', 'falsch'), '198.51.100.1')).status, 401);
  assert.equal((await get(basic('root', 'ein-langes-passwort'), '198.51.100.1')).status, 401);
  assert.equal((await get({}, '198.51.100.1')).status, 401);
  assert.equal((await get(basic('admin', 'changeme'), '198.51.100.1')).status, 401);
  // Anmeldung ohne Doppelpunkt, falsches Schema
  assert.equal((await get({ Authorization: `Basic ${Buffer.from('adminein-langes-passwort').toString('base64')}` }, '198.51.100.1')).status, 401);
  assert.equal((await get({ Authorization: 'Bearer abc' }, '198.51.100.1')).status, 401);
});

test('AC-10: nach 10 Fehlversuchen je Adresse kommt 429, andere Adressen und Erfolg unterhalb der Sperre nicht betroffen', async () => {
  adminAuth.resetFailures();
  const ip = '198.51.100.20';
  for (let i = 0; i < 10; i++) assert.equal((await get(basic('admin', `falsch${i}`), ip)).status, 401);
  const blocked = await get(basic('admin', 'falsch-elf'), ip);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  // auch die richtigen Zugangsdaten sind für diese Adresse im Sperrfenster gesperrt
  assert.equal((await get(basic('admin', 'ein-langes-passwort'), ip)).status, 429);
  // andere Adresse unberührt
  assert.equal((await get(basic('admin', 'ein-langes-passwort'), '198.51.100.21')).status, 200);
  // neun Fehlversuche und dann Erfolg bleibt möglich
  const ip2 = '198.51.100.22';
  for (let i = 0; i < 9; i++) await get(basic('admin', 'x'), ip2);
  assert.equal((await get(basic('admin', 'ein-langes-passwort'), ip2)).status, 200);
  // Aufrufe ohne Zugangsdaten (Seitenaufruf) zählen nicht als Fehlversuch
  const ip3 = '198.51.100.23';
  for (let i = 0; i < 15; i++) await get({}, ip3);
  assert.equal((await get(basic('admin', 'ein-langes-passwort'), ip3)).status, 200);
});

test('AC-9: ohne Konfiguration keine Freigabe und der Start wird verweigert', () => {
  assert.throws(() => assertAdminConfig({}), /ADMIN_USER/);
  assert.throws(() => assertAdminConfig({ ADMIN_USER: 'a' }), /ADMIN_PASSWORD ist nicht gesetzt/);
  assert.throws(() => assertAdminConfig({ ADMIN_USER: 'a', ADMIN_PASSWORD: 'changeme' }), /changeme/);
  assert.throws(() => assertAdminConfig({ ADMIN_USER: 'a', ADMIN_PASSWORD: '' }), /nicht gesetzt/);
  assert.deepEqual(assertAdminConfig({ ADMIN_USER: 'a', ADMIN_PASSWORD: 'x'.repeat(12) }), []);
  assert.equal(assertAdminConfig({ ADMIN_USER: 'a', ADMIN_PASSWORD: 'kurz' }).length, 1);
});

test('AC-9: der echte Startvorgang beendet sich ohne Zugangsdaten mit Fehlercode und nennt den Grund', () => {
  const run = (env) =>
    spawnSync(process.execPath, [path.join(__dirname, '../src/index.js')], {
      env: { PATH: process.env.PATH, EVENTS_DB_PATH: ':memory:', PORT: '0', ...env },
      encoding: 'utf8',
      timeout: 20_000,
      cwd: os.tmpdir(), // nicht server/: dort läge eine echte .env, die dotenv laden würde
    });
  const missing = run({});
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /ADMIN_USER ist nicht gesetzt/);
  const def = run({ ADMIN_USER: 'admin', ADMIN_PASSWORD: 'changeme' });
  assert.equal(def.status, 1);
  assert.match(def.stderr, /changeme/);
});

test('ohne gesetzte Variablen gibt die Middleware nie frei', async () => {
  const saved = { ...process.env };
  delete process.env.ADMIN_USER;
  delete process.env.ADMIN_PASSWORD;
  try {
    const res = await get(basic('admin', 'changeme'), '198.51.100.30');
    assert.equal(res.status, 503);
  } finally {
    Object.assign(process.env, saved);
  }
});
