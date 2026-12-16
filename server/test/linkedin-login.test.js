// Netzwerk Stufe J4: Mit LinkedIn anmelden (nur bestehende Konten, Verknüpfen im Konto). LinkedIn selbst ist nachgebildet.
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { registerAndLogin, Client } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const linkedin = require('../src/auth/linkedin');

let server;
let base;
let code;
const calls = [];
let subject = 'li-sub-anna';
let failExchange = false;

before(async () => {
  process.env.PUBLIC_ORIGIN = 'https://hub.example.org';
  process.env.LINKEDIN_CLIENT_ID = 'client-id';
  process.env.LINKEDIN_CLIENT_SECRET = 'client-secret';
  linkedin.deps.fetch = async (url, opts) => {
    calls.push({ url: String(url), body: opts?.body ? String(opts.body) : null, auth: opts?.headers?.authorization ?? null });
    if (failExchange) return { ok: false, status: 400, json: async () => ({}) };
    if (String(url).includes('accessToken')) return { ok: true, status: 200, json: async () => ({ access_token: 'tok' }) };
    return { ok: true, status: 200, json: async () => ({ sub: subject, name: 'Nicht gespeichert', email: 'x@example.org' }) };
  };
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  code = accessCodes.createCode({ label: 'G', maxUses: 50 }).code;
});
after(() => server.close());

const stateOf = (res) => new URL(res.headers.get('location')).searchParams.get('state');
async function startAndReturn(client, mode, { code: c = 'auth-code', state } = {}) {
  const s = await client.get(`/auth/linkedin/start${mode === 'link' ? '?mode=link' : ''}`, { manual: true });
  assert.equal(s.status, 302);
  return { start: s, cb: await client.get(`/auth/linkedin/callback?code=${c}&state=${state ?? stateOf(s)}`, { manual: true }) };
}

test('Ohne Konfiguration nicht verfügbar; mit Konfiguration meldet /health es', async () => {
  const c = new Client(base);
  assert.equal((await c.get('/health')).json.linkedin, true);
  delete process.env.LINKEDIN_CLIENT_SECRET;
  assert.equal((await c.get('/health')).json.linkedin, false);
  assert.equal((await c.get('/auth/linkedin/start', { manual: true })).status, 404);
  process.env.LINKEDIN_CLIENT_SECRET = 'client-secret';
});

test('Verknüpfen im Konto, danach mit LinkedIn anmelden', async () => {
  const anna = await registerAndLogin(base, 'anna@example.org', code);
  assert.equal((await anna.get('/auth/me')).json.linkedin.linked, false);
  const { start, cb } = await startAndReturn(anna, 'link');
  const url = new URL(start.headers.get('location'));
  assert.equal(url.origin + url.pathname, 'https://www.linkedin.com/oauth/v2/authorization');
  assert.equal(url.searchParams.get('scope'), 'openid profile email');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://hub.example.org/api/auth/linkedin/callback');
  assert.match(start.setCookies.join(';'), /__Host-lnkd=.*HttpOnly.*SameSite=Lax.*Secure/);
  assert.equal(cb.headers.get('location'), '/konto?linkedin=verknuepft');
  assert.equal((await anna.get('/auth/me')).json.linkedin.linked, true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM auth_identities').get().n, 1);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM auth_identities').all()).includes('li-sub-anna'), 'nur ein Suchwert');
  // Anmelden ohne Sitzung
  const fresh = new Client(base);
  const login = await startAndReturn(fresh, 'login');
  assert.equal(login.cb.headers.get('location'), '/');
  assert.equal((await fresh.get('/auth/me')).status, 200);
  // Die Kennung kam mit dem Code-Austausch (Secret nur serverseitig), das Token nur im Header
  assert.ok(calls.some((c) => c.url.includes('accessToken') && c.body.includes('client_secret=client-secret')));
  assert.ok(calls.some((c) => c.auth === 'Bearer tok'));
  assert.equal((await anna.get('/auth/me/export')).json.linkedinLinked, true);
});

test('Unbekannte LinkedIn-Kennung legt kein Konto an und führt nichts per E-Mail zusammen', async () => {
  subject = 'li-sub-fremd';
  const stranger = new Client(base);
  const { cb } = await startAndReturn(stranger, 'login');
  assert.equal(cb.headers.get('location'), '/anmelden?linkedin=unbekannt');
  assert.equal((await stranger.get('/auth/me')).status, 401);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

test('Falscher oder fehlender state, Wiederholung, Fehler bei LinkedIn', async () => {
  subject = 'li-sub-anna';
  const c = new Client(base);
  assert.equal((await startAndReturn(c, 'login', { state: 'falsch' })).cb.headers.get('location'), '/anmelden?linkedin=abgelaufen');
  assert.equal((await c.get('/auth/linkedin/callback?code=x&state=abc', { manual: true })).headers.get('location'), '/anmelden?linkedin=abgelaufen', 'ohne Cookie');
  const s = await c.get('/auth/linkedin/start', { manual: true });
  const ok = await c.get(`/auth/linkedin/callback?code=x&state=${stateOf(s)}`, { manual: true });
  assert.equal(ok.headers.get('location'), '/');
  failExchange = true;
  const bad = await startAndReturn(new Client(base), 'login');
  assert.equal(bad.cb.headers.get('location'), '/anmelden?linkedin=fehler');
  failExchange = false;
  const denied = new Client(base);
  const s2 = await denied.get('/auth/linkedin/start', { manual: true });
  assert.equal((await denied.get(`/auth/linkedin/callback?error=access_denied&state=${stateOf(s2)}`, { manual: true })).headers.get('location'), '/anmelden?linkedin=abgebrochen');
});

test('Verknüpfen: Kennung eines anderen Kontos wird abgelehnt; Lösen und Konto löschen', async () => {
  const ben = await registerAndLogin(base, 'ben@example.org', code);
  const { cb } = await startAndReturn(ben, 'link'); // subject = li-sub-anna, gehört Anna
  assert.equal(cb.headers.get('location'), '/konto?linkedin=belegt');
  assert.equal((await ben.get('/auth/linkedin/start?mode=link', { manual: true })).status, 302);
  const nobody = new Client(base);
  assert.equal((await nobody.get('/auth/linkedin/start?mode=link', { manual: true })).headers.get('location'), '/anmelden?linkedin=anmelden');
  assert.equal((await nobody.delete('/auth/linkedin')).status, 401);
  subject = 'li-sub-ben';
  await startAndReturn(ben, 'link');
  assert.equal((await ben.delete('/auth/linkedin')).json.unlinked, true);
  assert.equal((await ben.get('/auth/me')).json.linkedin.linked, false);
  await startAndReturn(ben, 'link');
  assert.equal((await ben.delete('/auth/me')).status, 204);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM auth_identities').get().n, 1, 'Verknüpfung wird mit dem Konto gelöscht');
});
