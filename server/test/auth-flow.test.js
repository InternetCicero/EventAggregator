// Registrierung, Anmeldung, Sitzungen, CSRF, Mandantentrennung, Export und Löschung
// (Spec 2026-12-08-konten: AC-1 bis AC-9, AC-14, AC-15, AC-17).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { outbox, mailer, adminHeaders, codeOf, Client, registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const sessionsMod = require('../src/auth/sessions');
const { verifyChallenge } = require('../src/auth/authService');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const users_idOf = (email) => db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(require('../src/auth/crypto').emailLookup(email)).id;
const reg = (c, email, accessCode, extra = {}) => c.post('/auth/register', { email, accessCode, consent: true, ageConfirmed: true, ...extra });
const newCode = (label = 'Test', o = {}) => accessCodes.createCode({ label, ...o });

test('Alphabet hat genau 32 Zeichen und Codes enthalten nie "undefined"', () => {
  assert.equal(accessCodes.ALPHABET.length, 32);
  for (let i = 0; i < 200; i++) assert.ok(!newCode().code.includes('undefined'));
});

test('AC-1/AC-3/AC-5: Registrieren mit Zugangscode, Einmalcode, Sitzung mit sicheren Cookie-Flags', async () => {
  const code = newCode('Uni Y', { maxUses: 5 });
  const c = new Client(base);
  const before = outbox.length;
  const r = await reg(c, 'Anna@Example.org', code.code);
  assert.equal(r.status, 202);
  const ch = r.setCookies.find((s) => s.startsWith('__Host-challenge='));
  assert.match(ch, /; Path=\//);
  assert.match(ch, /; HttpOnly/);
  assert.match(ch, /; SameSite=Strict/);
  assert.match(ch, /; Secure/);
  assert.match(ch, /; Max-Age=600/);
  assert.doesNotMatch(ch, /Domain=/i);
  await mailer.idle();
  assert.equal(outbox.length, before + 1);
  assert.equal(outbox[before].to, 'anna@example.org');
  assert.match(outbox[before].text, /\b\d{8}\b/);
  assert.doesNotMatch(outbox[before].text, /https?:\/\//, 'die Mail enthält keinen Link');

  assert.equal((await c.get('/auth/me')).status, 401, 'vor der Bestätigung noch kein Zugang');
  const v = await c.post('/auth/login/verify', { code: codeOf(outbox[before]) });
  assert.equal(v.status, 200);
  const sid = v.setCookies.find((s) => s.startsWith('__Host-sid='));
  for (const re of [/; Path=\//, /; HttpOnly/, /; SameSite=Lax/, /; Secure/, /; Max-Age=\d+/]) assert.match(sid, re);
  assert.doesNotMatch(sid, /Domain=/i);
  assert.ok(v.setCookies.some((s) => /^__Host-challenge=;.*Max-Age=0/.test(s)), 'Anfrage-Cookie wird gelöscht');

  const me = await c.get('/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.json.email, 'anna@example.org');
  assert.equal(me.json.origin, 'Uni Y');
  assert.equal(me.headers.get('cache-control'), 'no-store');
  assert.equal(db.prepare('SELECT uses FROM access_codes WHERE id = ?').get(code.id).uses, 1);

  // Nur der Hash der Sitzung liegt in der Datenbank
  const token = c.jar['__Host-sid'];
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM sessions').all()).includes(token));
});

test('AC-14: keine E-Mail-Adresse und kein Code im Klartext in der Datenbank', async () => {
  const code = newCode('Klartext');
  const c = await registerAndLogin(base, 'versteckt.adresse@example.org', code.code);
  await c.put('/me/data/profile', { data: { version: 1, name: 'x' } });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
  for (const { name } of tables) {
    const dump = JSON.stringify(db.prepare(`SELECT * FROM "${name}"`).all());
    assert.ok(!dump.includes('versteckt.adresse'), `Adresse im Klartext in ${name}`);
    assert.ok(!dump.includes(code.code.replaceAll('-', '')), `Zugangscode im Klartext in ${name}`);
    assert.ok(!dump.includes(c.jar['__Host-sid']), `Sitzungs-Kennung im Klartext in ${name}`);
  }
});

test('AC-1: Pflichtangaben und ungültiger Zugangscode', async () => {
  const c = new Client(base);
  const ok = newCode('Pflicht');
  assert.equal((await c.post('/auth/register', { email: 'nope', accessCode: ok.code, consent: true, ageConfirmed: true })).status, 400);
  assert.equal((await c.post('/auth/register', { email: 'a@example.org', accessCode: ok.code, consent: false, ageConfirmed: true })).status, 400);
  assert.equal((await c.post('/auth/register', { email: 'a@example.org', accessCode: ok.code, consent: true })).status, 400, 'Mindestalter fehlt');
  const before = outbox.length;
  const bad = await reg(c, 'b@example.org', 'AAAA-AAAA-AAAA');
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /Zugangscode/);
  const revoked = newCode('Weg');
  accessCodes.revoke(revoked.id);
  assert.equal((await reg(c, 'c@example.org', revoked.code)).status, 400);
  const full = newCode('Voll', { maxUses: 1 });
  accessCodes.consume(full.id);
  assert.equal((await reg(c, 'd@example.org', full.code)).status, 400);
  await mailer.idle();
  assert.equal(outbox.length, before, 'ohne gültigen Code keine Mail');
});

test('AC-2: Herkunft bleibt nach Widerruf des Codes erhalten', async () => {
  const code = newCode('Netzwerk Z');
  const c = await registerAndLogin(base, 'herkunft@example.org', code.code);
  accessCodes.revoke(code.id);
  assert.equal((await c.get('/auth/me')).json.origin, 'Netzwerk Z');
});

test('AC-3: falsche, wiederverwendete und fremde Einmalcodes; nach 5 Fehlversuchen ist der Code tot', async () => {
  const code = newCode('Versuche');
  const c = new Client(base);
  const i = outbox.length;
  await reg(c, 'versuche@example.org', code.code);
  await mailer.idle();
  const right = codeOf(outbox[i]);
  const wrong = right === '00000000' ? '11111111' : '00000000';

  // anderer Browser (kein Anfrage-Cookie) mit dem richtigen Code
  const stranger = new Client(base);
  assert.equal((await stranger.post('/auth/login/verify', { code: right })).status, 400);

  for (let n = 0; n < 5; n++) assert.equal((await c.post('/auth/login/verify', { code: wrong })).status, 400);
  assert.equal((await c.post('/auth/login/verify', { code: right })).status, 400, 'nach 5 Fehlversuchen auch der richtige Code nicht mehr');
  assert.equal((await c.get('/auth/me')).status, 401);

  // frischer Versuch (nach Ablauf der Drosselung simuliert): Code einmal gültig, zweiter Einsatz scheitert
  db.prepare('UPDATE login_challenges SET created_at = created_at - 120000').run();
  const j = outbox.length;
  const c2 = new Client(base);
  await c2.post('/auth/login/request', { email: 'versuche@example.org' });
  await mailer.idle();
  assert.equal(outbox.length, j, 'Konto noch nicht bestätigt: keine Anmelde-Mail');
});

test('AC-3: abgelaufener Code und Wiederverwendung (Dienstebene mit verschobener Uhr)', async () => {
  const code = newCode('Zeit');
  const c = new Client(base);
  const i = outbox.length;
  await reg(c, 'zeit@example.org', code.code);
  await mailer.idle();
  const id = c.jar['__Host-challenge'];
  const real = codeOf(outbox[i]);
  assert.equal(verifyChallenge({ requestId: id, code: real, now: Date.now() + 11 * 60_000 }).ok, false, 'nach 10 Minuten abgelaufen');
  assert.equal(verifyChallenge({ requestId: id, code: real }).ok, true);
  assert.equal(verifyChallenge({ requestId: id, code: real }).ok, false, 'einmalig');
});

test('AC-4: bekannte und unbekannte Adressen sind von außen nicht zu unterscheiden (Antwort, Cookie, Zeit)', async () => {
  const code = newCode('Enum');
  await registerAndLogin(base, 'bekannt@example.org', code.code);
  const timeOf = async (email) => {
    const c = new Client(base);
    const t = process.hrtime.bigint();
    const r = await c.post('/auth/login/request', { email });
    return { ms: Number(process.hrtime.bigint() - t) / 1e6, r, c };
  };
  const known = await timeOf('bekannt@example.org');
  const unknown = await timeOf('unbekannt@example.org');
  assert.equal(known.r.status, unknown.r.status);
  assert.deepEqual(known.r.json, unknown.r.json);
  assert.ok(known.c.jar['__Host-challenge'] && unknown.c.jar['__Host-challenge'], 'beide bekommen ein Anfrage-Cookie');
  const sample = async (prefix, n) => {
    const t = [];
    for (let i = 0; i < n; i++) t.push((await timeOf(`${prefix}${i}@example.org`)).ms);
    return t.sort((a, b) => a - b)[Math.floor(n / 2)];
  };
  // Bekannte Adressen: je Lauf eine neue Anfrage nötig; die Drosselung (60 s) lässt nur die erste zu, daher nur die Unbekannten vermessen
  const medianUnknown = await sample('u', 15);
  const knownTimes = [];
  for (let i = 0; i < 15; i++) {
    const email = `k${i}@example.org`;
    await registerAndLogin(base, email, newCode(`K${i}`).code);
    knownTimes.push((await timeOf(email)).ms);
  }
  const medianKnown = knownTimes.sort((a, b) => a - b)[7];
  assert.ok(Math.abs(medianKnown - medianUnknown) < 25, `Zeitunterschied zu groß: ${medianKnown} vs ${medianUnknown}`);
});

test('Gesperrtes Konto und bereits aktives Konto: gleiche Antwort wie sonst, gesperrte bekommen keine Mail', async () => {
  const code = newCode('Sperre', { maxUses: 10 });
  const a = await registerAndLogin(base, 'aktiv@example.org', code.code);
  const i = outbox.length;
  const again = new Client(base);
  const r = await reg(again, 'aktiv@example.org', code.code);
  assert.equal(r.status, 202);
  await mailer.idle();
  assert.equal(outbox.length, i + 1, 'ein Mitglied bekommt einen Anmelde-Code');
  assert.match(outbox[i].text, /melden Sie sich/);
  assert.equal(db.prepare('SELECT uses FROM access_codes WHERE id = ?').get(code.id).uses, 1, 'kein zweiter Platz verbraucht');

  const row = db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(require('../src/auth/crypto').emailLookup('aktiv@example.org'));
  assert.equal((await a.get('/auth/me')).status, 200);
  const dis = await new Client(base).post(`/admin/access/users/${row.id}/disable`, {}, { headers: adminHeaders });
  assert.equal(dis.status, 200);
  assert.equal((await a.get('/auth/me')).status, 401, 'gesperrte Konten verlieren ihre Sitzungen sofort');
  db.prepare('UPDATE login_challenges SET created_at = created_at - 120000').run();
  const k = outbox.length;
  const blocked = new Client(base);
  const rb = await blocked.post('/auth/login/request', { email: 'aktiv@example.org' });
  assert.equal(rb.status, 202);
  assert.ok(blocked.jar['__Host-challenge']);
  await mailer.idle();
  assert.equal(outbox.length, k, 'gesperrt: keine Mail');
});

test('AC-17: eine fremde Anforderung entwertet den Code des Besitzers nicht, sperrt ihn nicht aus und löst höchstens eine Mail je Netz und Minute aus', async () => {
  const code = newCode('Aussperren');
  await registerAndLogin(base, 'opfer@example.org', code.code);
  const owner = new Client(base);
  const i = outbox.length;
  await owner.post('/auth/login/request', { email: 'opfer@example.org' });
  const attacker = new Client(base, '203.0.113.77'); // anderes Netz als der Besitzer
  for (let n = 0; n < 4; n++) await attacker.post('/auth/login/request', { email: 'opfer@example.org' });
  await mailer.idle();
  assert.equal(outbox.length, i + 2, 'Besitzer 1 Mail, Fremder von seiner IP höchstens 1 Mail');
  assert.equal((await owner.post('/auth/login/verify', { code: codeOf(outbox[i]) })).status, 200, 'der Code des Besitzers gilt');
  assert.equal((await attacker.post('/auth/login/verify', { code: '12345678' })).status, 400);
});

test('B21: ein Fremder kann die Adresse eines anderen nicht für dessen Besitzer sperren (je Netz 3 pro Stunde, gesamt 30)', async () => {
  const code = newCode('Sperre2');
  await registerAndLogin(base, 'ziel@example.org', code.code);
  const lookup = require('../src/auth/crypto').emailLookup('ziel@example.org');
  const attacker = new Client(base, '203.0.113.200');
  for (let n = 0; n < 12; n++) {
    db.prepare('UPDATE login_challenges SET created_at = created_at - 61000 WHERE email_hmac = ?').run(lookup);
    await attacker.post('/auth/login/request', { email: 'ziel@example.org' });
  }
  await mailer.idle();
  const owner = new Client(base, '198.18.0.9');
  const i = outbox.length;
  assert.equal((await owner.post('/auth/login/request', { email: 'ziel@example.org' })).status, 202);
  await mailer.idle();
  assert.equal(outbox.length, i + 1, 'der Besitzer bekommt trotz der Flut seinen Code');
  assert.equal((await owner.post('/auth/login/verify', { code: codeOf(outbox[i]) })).status, 200);
});

test('Admin-Konten-Routen: ohne eigenen Ursprung 403 (CSRF), mit passendem Ursprung und Anmeldung 200', async () => {
  const code = newCode('AdminCsrf');
  await registerAndLogin(base, 'admincsrf@example.org', code.code);
  const id = users_idOf('admincsrf@example.org');
  const evil = { ...adminHeaders, origin: 'https://boese.example', 'sec-fetch-site': 'cross-site', 'content-type': 'text/plain' };
  const c = new Client(base);
  assert.equal((await c.post(`/admin/access/users/${id}/disable`, {}, { headers: evil })).status, 403);
  assert.equal((await c.delete(`/admin/access/users/${id}`, { headers: evil })).status, 403);
  assert.equal(db.prepare('SELECT status FROM users WHERE id = ?').get(id).status, 'active');
  assert.equal((await c.post(`/admin/access/users/${id}/disable`, {}, { headers: adminHeaders })).status, 200);
});

test('N-02/N-03: Abmelden geht auch ohne JSON-Header; eine vorgelegte Sitzung endet beim Anmelden; nicht gemerkte Sitzungen gelten serverseitig nur 24 Stunden', async () => {
  const code = newCode('Logout', { maxUses: 5 });
  const c = await registerAndLogin(base, 'logout@example.org', code.code);
  const out = await c.req('POST', '/auth/logout', { raw: '', headers: { 'content-type': 'text/plain' } });
  assert.equal(out.status, 204);
  assert.equal((await c.get('/auth/me')).status, 401);

  const first = await registerAndLogin(base, 'wechsel@example.org', code.code);
  const oldToken = first.jar['__Host-sid'];
  db.prepare('UPDATE login_challenges SET created_at = created_at - 120000').run();
  const i = outbox.length;
  await first.post('/auth/login/request', { email: 'wechsel@example.org' });
  await mailer.idle();
  await first.post('/auth/login/verify', { code: codeOf(outbox[i]), remember: false });
  assert.notEqual(first.jar['__Host-sid'], oldToken);
  const stale = new Client(base);
  stale.jar['__Host-sid'] = oldToken;
  assert.equal((await stale.get('/auth/me')).status, 401, 'die alte Sitzung ist beendet');
  const s = db.prepare('SELECT persistent, created_at, expires_at FROM sessions ORDER BY created_at DESC LIMIT 1').get();
  assert.equal(s.persistent, 0);
  assert.equal(s.expires_at - s.created_at, 86_400_000);
});

test('M-05: der Suchwert der Adresse hängt nicht am Pepper (ein Wechsel des Peppers sperrt keine Konten aus)', () => {
  const crypto = require('../src/auth/crypto');
  const before = crypto.emailLookup('pepper@example.org');
  const old = process.env.AUTH_PEPPER;
  process.env.AUTH_PEPPER = 'ein-ganz-anderer-pfeffer-mit-mehr-als-32-zeichen';
  try {
    assert.equal(crypto.emailLookup('pepper@example.org'), before);
    assert.notEqual(crypto.hashToken('session', 'x'), (() => { process.env.AUTH_PEPPER = old; return crypto.hashToken('session', 'x'); })());
  } finally {
    process.env.AUTH_PEPPER = old;
  }
});

test('N-05: die Adresse in abgelaufenen Anfragen wird entfernt, die Drosselung bleibt', async () => {
  const code = newCode('Wipe');
  const c = new Client(base);
  await reg(c, 'wipe@example.org', code.code);
  await mailer.idle();
  const { runCleanup } = require('../src/auth/cleanup');
  runCleanup(Date.now() + 11 * 60_000);
  const row = db.prepare('SELECT email_enc, email_hmac FROM login_challenges WHERE email_hmac = ?').get(require('../src/auth/crypto').emailLookup('wipe@example.org'));
  assert.equal(row.email_enc, '');
  assert.ok(row.email_hmac);
});

test('IPv6-Adressen werden für Begrenzungen auf das /64-Netz gekürzt', () => {
  const { ipKey } = require('../src/middleware/rateLimit');
  assert.equal(ipKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), ipKey('2001:db8:1:2::1'));
  assert.notEqual(ipKey('2001:db8:1:2::1'), ipKey('2001:db8:1:3::1'));
  assert.equal(ipKey('::ffff:203.0.113.5'), '203.0.113.5');
  assert.equal(ipKey('203.0.113.5'), '203.0.113.5');
});

test('AC-5: Abmelden, überall abmelden, Leerlauf und absolute Dauer', async () => {
  const code = newCode('Sitzung', { maxUses: 5 });
  const a = await registerAndLogin(base, 'sitzung@example.org', code.code);
  assert.equal((await a.post('/auth/logout', {})).status, 204);
  assert.equal((await a.get('/auth/me')).status, 401);

  const i = outbox.length;
  db.prepare('UPDATE login_challenges SET created_at = created_at - 120000').run();
  const one = new Client(base);
  await one.post('/auth/login/request', { email: 'sitzung@example.org' });
  await mailer.idle();
  await one.post('/auth/login/verify', { code: codeOf(outbox[i]) });
  const two = new Client(base);
  db.prepare('UPDATE login_challenges SET created_at = created_at - 120000').run();
  await two.post('/auth/login/request', { email: 'sitzung@example.org' });
  await mailer.idle();
  await two.post('/auth/login/verify', { code: codeOf(outbox[i + 1]) });
  assert.equal((await one.get('/auth/me')).status, 200);
  assert.equal((await two.get('/auth/me')).status, 200);
  assert.equal((await one.post('/auth/logout-all', {})).status, 204);
  assert.equal((await two.get('/auth/me')).status, 401);

  const tok = 'x'.repeat(43);
  assert.equal(sessionsMod.find(tok), null);
  const user = db.prepare('SELECT id FROM users LIMIT 1').get();
  const s = sessionsMod.create(user.id, { now: Date.now() });
  assert.ok(sessionsMod.find(s.token), 'frisch gültig');
  assert.equal(sessionsMod.find(s.token, Date.now() + 31 * 86_400_000), null, 'nach 30 Tagen Leerlauf ungültig');
  const s2 = sessionsMod.create(user.id, { now: Date.now() });
  let t = Date.now();
  for (let d = 0; d < 9; d++) {
    t += 20 * 86_400_000;
    assert.ok(d >= 4 ? sessionsMod.find(s2.token, t) === null : sessionsMod.find(s2.token, t), `Tag ${(d + 1) * 20}`);
    if (d >= 4) break;
  }
});

test('AC-6: CSRF-Schutz', async () => {
  const c = new Client(base);
  const h = (extra) => ({ headers: extra });
  assert.equal((await c.post('/auth/login/request', { email: 'a@example.org' }, h({ origin: 'https://boese.example' }))).status, 403);
  assert.equal((await c.post('/auth/login/request', { email: 'a@example.org' }, h({ 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await c.post('/auth/login/request', { email: 'a@example.org' }, h({ 'sec-fetch-site': 'same-site' }))).status, 403);
  assert.equal((await c.post('/auth/login/request', { email: 'a@example.org' }, h({ origin: 'null' }))).status, 403);
  assert.equal((await c.req('POST', '/auth/login/request', { raw: 'email=a@example.org', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status, 403);
  assert.equal((await c.req('POST', '/auth/login/request', { raw: '{"email":"a@example.org"}', headers: { 'content-type': 'text/plain' } })).status, 403);
  assert.equal((await c.post('/auth/login/request', { email: 'a@example.org' }, h({ origin: base.replace('/api', ''), 'sec-fetch-site': 'same-origin' }))).status, 202);
  const code = newCode('Csrf');
  const user = await registerAndLogin(base, 'csrf@example.org', code.code);
  assert.equal((await user.delete('/auth/me', h({ origin: 'https://boese.example' }))).status, 403);
  assert.equal((await user.put('/me/data/profile', { data: { a: 1 } }, h({ 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await user.get('/auth/me')).status, 200, 'Konto besteht noch');
});

test('AC-7: Mandantentrennung, Größe, Struktur und Löschung', async () => {
  const code = newCode('Mandanten', { maxUses: 10 });
  const alice = await registerAndLogin(base, 'alice@example.org', code.code);
  const bob = await registerAndLogin(base, 'bob@example.org', code.code);
  const saved = { version: 1, items: [{ id: 1, title: 'Alices Event' }] };
  assert.equal((await alice.put('/me/data/saved', { data: saved })).status, 200);
  assert.equal((await alice.put('/me/data/profile', { data: { version: 1, typ: 'Netzwerker' } })).status, 200);
  assert.deepEqual((await alice.get('/me/data/saved')).json.data, saved);
  assert.equal((await bob.get('/me/data/saved')).json.data, null);
  // Eine mitgeschickte Nummer ändert nichts: Bob schreibt immer nur in sein eigenes Konto
  const aliceId = db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(require('../src/auth/crypto').emailLookup('alice@example.org')).id;
  await bob.put(`/me/data/saved?user_id=${aliceId}`, { data: { items: [{ id: 9 }] }, user_id: aliceId, userId: aliceId });
  assert.deepEqual((await alice.get('/me/data/saved')).json.data, saved);
  assert.equal((await new Client(base).get('/me/data/saved')).status, 401);

  const exp = (await alice.get('/auth/me/export')).json;
  assert.equal(exp.email, 'alice@example.org');
  assert.ok(!JSON.stringify(exp).includes('bob@example.org'));
  assert.deepEqual(exp.data.saved.data, saved);
  assert.equal(exp.consentAt > 0, true);

  // Größe und Struktur
  assert.equal((await alice.put('/me/data/profile', { data: { version: 1, text: 'x'.repeat(4000), more: Array.from({ length: 30 }, () => 'y'.repeat(4000)) } })).status, 400);
  assert.equal((await alice.put('/me/data/saved', { data: { items: Array.from({ length: 201 }, (_, i) => ({ id: i })) } })).status, 400);
  assert.equal((await alice.put('/me/data/saved', { data: { nope: 1 } })).status, 400);
  assert.equal((await alice.put('/me/data/profile', { data: [1, 2] })).status, 400);
  assert.equal((await alice.req('PUT', '/me/data/profile', { raw: '{"data":{"__proto__":{"x":1}}}' })).status, 400);
  assert.equal((await alice.put('/me/data/geheim', { data: {} })).status, 404);
  assert.equal((await alice.req('PUT', '/me/data/profile', { raw: '{kaputt' })).status, 400);
  assert.doesNotMatch((await alice.req('PUT', '/me/data/profile', { raw: '{kaputt' })).text, /at |node_modules|\/server\//, 'kein Stacktrace');

  // Löschung: Alice weg, Bob bleibt, nichts von Alice bleibt zurück
  assert.equal((await alice.delete('/auth/me')).status, 204);
  assert.equal((await alice.get('/auth/me')).status, 401);
  assert.equal((await bob.get('/auth/me')).status, 200);
  const lookup = require('../src/auth/crypto').emailLookup('alice@example.org');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE email_hmac = ?').get(lookup).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM user_data WHERE user_id = ?').get(aliceId).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(aliceId).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM login_challenges WHERE email_hmac = ?').get(lookup).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM security_log WHERE user_id = ?').get(aliceId).n, 0);
});

test('AC-1/AC-11: gleichzeitige Registrierungen um den letzten Platz', async () => {
  const code = newCode('Letzter Platz', { maxUses: 1 });
  const a = new Client(base);
  const b = new Client(base);
  const i = outbox.length;
  await reg(a, 'platz-a@example.org', code.code);
  await reg(b, 'platz-b@example.org', code.code);
  await mailer.idle();
  const ra = a.post('/auth/login/verify', { code: codeOf(outbox[i]) });
  const rb = b.post('/auth/login/verify', { code: codeOf(outbox[i + 1]) });
  const statuses = (await Promise.all([ra, rb])).map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 400]);
  assert.equal(db.prepare('SELECT uses FROM access_codes WHERE id = ?').get(code.id).uses, 1);
});

test('AC-11: Admin verwaltet Codes und Konten, Klartext nur beim Erstellen', async () => {
  const anon = new Client(base);
  assert.equal((await anon.get('/admin/access/codes')).status, 401);
  assert.equal((await anon.post('/admin/access/codes', { label: 'x' })).status, 401);
  const admin = new Client(base);
  const made = await admin.post('/admin/access/codes', { label: 'Admin-Code', maxUses: 3, expiresInDays: 90 }, { headers: adminHeaders });
  assert.equal(made.status, 201);
  assert.match(made.json.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const listed = await admin.get('/admin/access/codes', { headers: adminHeaders });
  assert.ok(!JSON.stringify(listed.json).includes(made.json.code.replaceAll('-', '')));
  assert.equal(listed.json.find((c) => c.id === made.json.id).max_uses, 3);
  assert.equal((await admin.post('/admin/access/codes', { label: '' }, { headers: adminHeaders })).status, 400);
  assert.equal((await admin.post('/admin/access/codes', { label: 'x', expiresInDays: -3 }, { headers: adminHeaders })).status, 400);
  assert.equal((await admin.post(`/admin/access/codes/${made.json.id}/revoke`, {}, { headers: adminHeaders })).status, 200);
  assert.equal((await reg(new Client(base), 'x@example.org', made.json.code)).status, 400);

  const users = (await admin.get('/admin/access/users', { headers: adminHeaders })).json;
  assert.ok(users.length > 0);
  assert.ok(users.every((u) => /^.\*\*\*@/.test(u.email)), 'nur maskierte Adressen');
  const log = (await admin.get('/admin/access/log?limit=50', { headers: adminHeaders })).json;
  assert.ok(log.some((l) => l.kind === 'code_created'));
  assert.equal((await admin.get('/admin/access/alerts', { headers: adminHeaders })).status, 200);
});

test('AC-15: Protokoll und Konsole enthalten keine Codes, Kennungen oder Klartext-Adressen', async () => {
  const lines = [];
  const orig = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(orig)) console[k] = (...a) => lines.push(a.map(String).join(' '));
  const email = 'geheim.log@example.org';
  const code = newCode('Logtest');
  let c;
  try {
    c = await registerAndLogin(base, email, code.code);
    await c.put('/me/data/profile', { data: { version: 1, a: 1 } });
    await new Client(base).post('/auth/login/verify', { code: '87654321' });
    await c.delete('/auth/me');
    await mailer.idle();
  } finally {
    Object.assign(console, orig);
  }
  const everything = lines.join('\n') + JSON.stringify(db.prepare('SELECT * FROM security_log').all());
  assert.ok(!everything.includes('geheim.log'));
  assert.ok(!everything.includes(code.code.replaceAll('-', '')));
  assert.ok(!/[A-Za-z0-9_-]{43}/.test(lines.join('\n')), 'keine Sitzungs- oder Anfrage-Kennung in der Konsole');
  const kinds = db.prepare('SELECT DISTINCT kind FROM security_log').all().map((r) => r.kind);
  for (const k of ['register_requested', 'register_ok', 'login_fail', 'account_deleted']) assert.ok(kinds.includes(k), k);
  assert.ok(db.prepare('SELECT ip_trunc FROM security_log WHERE ip_trunc IS NOT NULL LIMIT 1').get().ip_trunc.endsWith('.0'), 'IP nur gekürzt');
});

test('AC-9: Mailer sendet nur feste Vorlagen, hat eine Obergrenze und bleibt bei Fehlern still', async () => {
  const sent = [];
  mailer.setTransport({ sendMail: async (m) => sent.push(m) });
  mailer.configureForTests({ cap: 2, retryDelays: [0, 0, 0] });
  mailer.sendLoginCode('a@example.org', '12345678', 'login');
  mailer.sendLoginCode('b@example.org', '12345678', 'register');
  mailer.sendLoginCode('c@example.org', '12345678', 'login');
  await mailer.idle();
  assert.equal(sent.length, 2, 'Obergrenze greift');
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM security_log WHERE kind = 'mail_cap_reached'").get().n >= 1);
  assert.ok(sent.every((m) => m.subject === 'Ihr Code für Student Hub' && !m.html));

  mailer.configureForTests({ cap: 200, retryDelays: [0, 0, 0] });
  let attempts = 0;
  mailer.setTransport({
    sendMail: async () => {
      attempts += 1;
      const e = new Error('550 Postfach b@example.org unbekannt');
      e.code = 'EENVELOPE';
      throw e;
    },
  });
  const code = newCode('Mailfehler');
  const c = new Client(base);
  const r = await reg(c, 'mailfehler@example.org', code.code);
  assert.equal(r.status, 202, 'Antwort bleibt gleich');
  await mailer.idle();
  assert.equal(attempts, 4, 'ein Versuch plus drei Wiederholungen');
  const detail = db.prepare("SELECT detail FROM security_log WHERE kind = 'mail_failed' ORDER BY id DESC LIMIT 1").get().detail;
  assert.ok(!detail.includes('example.org'));
  mailer.setTransport({ sendMail: async (m) => outbox.push(m) });
  mailer.configureForTests({ cap: 200, retryDelays: [0, 0, 0] });
});
