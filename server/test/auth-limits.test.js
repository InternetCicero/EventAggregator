// Begrenzungen der Konten-Pfade (Spec 2026-12-08-konten: AC-1, B1, B4, B6).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'on';
const { Client, outbox, mailer, codeOf } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const accessCodes = require('../src/auth/accessCodes');
const authRouter = require('../src/routes/auth');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const reset = () => Object.values(authRouter._counters).forEach((c) => c.reset());
const reg = (c, email, accessCode) => c.post('/auth/register', { email, accessCode, consent: true, ageConfirmed: true });

test('B1: 10 falsche Zugangscodes je IP in 15 Minuten, dann 429 mit Retry-After; andere IPs nicht betroffen', async () => {
  reset();
  const good = accessCodes.createCode({ label: 'Limit' });
  const c = new Client(base, '203.0.113.50');
  // Die Registrierungs-Grenze (5 pro Stunde) würde vorher greifen; hier wird der Fehlversuchszähler einzeln geprüft
  for (let i = 0; i < 10; i++) {
    authRouter._counters.registerLimit.reset();
    assert.equal((await reg(c, `x${i}@example.org`, 'AAAA-AAAA-AAAA')).status, 400);
  }
  authRouter._counters.registerLimit.reset();
  const blocked = await reg(c, 'y@example.org', good.code);
  assert.equal(blocked.status, 429, 'auch der richtige Code wird während der Sperre nicht geprüft');
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  const other = new Client(base, '203.0.113.51');
  assert.equal((await reg(other, 'z@example.org', good.code)).status, 202);
});

test('Registrierungs-Grenze: nach 5 Versuchen je Stunde 429, auch mit falschem Code', async () => {
  reset();
  const c = new Client(base, '203.0.113.52');
  for (let i = 0; i < 5; i++) assert.equal((await reg(c, `q${i}@example.org`, 'AAAA-AAAA-AAAA')).status, 400);
  assert.equal((await reg(c, 'q6@example.org', 'AAAA-AAAA-AAAA')).status, 429);
});

test('B1: globale Grenze gegen verteiltes Raten (100 pro Stunde über viele IPs)', async () => {
  reset();
  const good = accessCodes.createCode({ label: 'Global' });
  for (let i = 0; i < 100; i++) await reg(new Client(base, `192.0.2.${(i % 250) + 1}`), `g${i}@example.org`, 'BBBB-BBBB-BBBB');
  const r = await reg(new Client(base, '192.0.2.250'), 'neu@example.org', good.code);
  assert.equal(r.status, 429);
});

test('B4: 10 falsche Einmalcodes je IP, dann 429', async () => {
  reset();
  const c = new Client(base, '203.0.113.60');
  for (let i = 0; i < 10; i++) assert.equal((await c.post('/auth/login/verify', { code: '00000000' })).status, 400);
  assert.equal((await c.post('/auth/login/verify', { code: '00000000' })).status, 429);
});

test('Registrierungen: 5 pro Stunde je IP; Anmelde-Anforderungen: 20 pro Stunde je IP', async () => {
  reset();
  const good = accessCodes.createCode({ label: 'Reg', maxUses: 50 });
  const c = new Client(base, '203.0.113.70');
  for (let i = 0; i < 5; i++) assert.equal((await reg(c, `r${i}@example.org`, good.code)).status, 202);
  assert.equal((await reg(c, 'r6@example.org', good.code)).status, 429);
  const d = new Client(base, '203.0.113.71');
  for (let i = 0; i < 20; i++) assert.equal((await d.post('/auth/login/request', { email: `l${i}@example.org` })).status, 202);
  assert.equal((await d.post('/auth/login/request', { email: 'l21@example.org' })).status, 429);
});

test('B21: pro Adresse höchstens 10 Anforderungen je Stunde, danach still ohne Mail, vorhandene Codes bleiben gültig', async () => {
  reset();
  const db = require('../src/db/index');
  const good = accessCodes.createCode({ label: 'Cap' });
  const owner = new Client(base, '203.0.113.80');
  const i = outbox.length;
  await reg(owner, 'cap@example.org', good.code);
  await mailer.idle();
  const ownersCode = codeOf(outbox[i]);
  for (let n = 0; n < 15; n++) {
    db.prepare('UPDATE login_challenges SET created_at = created_at - 61000 WHERE email_hmac = ?').run(require('../src/auth/crypto').emailLookup('cap@example.org'));
    await new Client(base, `203.0.113.${100 + n}`).post('/auth/login/request', { email: 'cap@example.org' });
  }
  await mailer.idle();
  const mails = outbox.slice(i).filter((m) => m.to === 'cap@example.org').length;
  assert.ok(mails <= 1, 'unbestätigtes Konto: höchstens die erste Mail, danach keine Anmelde-Mails');
  assert.equal((await owner.post('/auth/login/verify', { code: ownersCode })).status, 200, 'der Code des Besitzers gilt weiter');
});
