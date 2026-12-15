// Netzwerk Stufe J3: Abgleich importierter Kontaktlisten per Hash (Spec 2026-12-15-netzwerk-zielbild).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const app = require('../src/app');
const accessCodes = require('../src/auth/accessCodes');

let server;
let base;
const users = {};
const pubs = {};
const sha = (t) => createHash('sha256').update(t).digest('hex');
const profile = (name) => ({ displayName: name, bio: '', studySubject: '', city: '', goalKinds: [], styleType: null });
const FLAGS = { showProfile: true, showAttendance: false, showLeaderboard: false };

async function member(name, code, publish = true) {
  const client = await registerAndLogin(base, `${name.toLowerCase()}@example.org`, code);
  if (publish) {
    const r = await client.put('/me/public-profile', profile(name));
    pubs[name] = r.json.profile.publicId;
    await client.put('/me/visibility', FLAGS);
  }
  users[name] = client;
}
const match = (who, hashes) => users[who].post('/me/import/match', { hashes });

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const code = accessCodes.createCode({ label: 'G', maxUses: 50 });
  for (const n of ['Anna', 'Ben', 'Cara', 'Dora']) await member(n, code.code);
  await member('Ohne', code.code, false);
});
after(() => server.close());

test('Standard: niemand ist auffindbar', async () => {
  const r = await match('Anna', [{ k: 'e', h: sha('ben@example.org') }]);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.items, []);
  assert.equal((await users.Ben.get('/me/visibility')).json.discoverable, false);
});

test('Auffindbar: Treffer per E-Mail und LinkedIn, ohne Profil nicht möglich', async () => {
  assert.equal((await users.Ohne.put('/me/discoverable', { on: true })).status, 400);
  assert.equal((await users.Ben.put('/me/discoverable', { on: true })).status, 200);
  assert.equal((await users.Ben.get('/me/visibility')).json.discoverable, true);
  const byMail = await match('Anna', [{ k: 'e', h: sha('ben@example.org') }, { k: 'e', h: sha('nobody@example.org') }]);
  assert.deepEqual(byMail.json.items.map((i) => i.displayName), ['Ben']);
  assert.equal(byMail.json.items[0].publicId, pubs.Ben);
  assert.deepEqual((await match('Anna', [{ k: 'l', h: sha('cara-muster') }])).json.items, []);
  await users.Cara.put('/me/linkedin', { url: 'https://www.linkedin.com/in/Cara-Muster/' });
  await users.Cara.put('/me/discoverable', { on: true });
  assert.deepEqual((await match('Anna', [{ k: 'l', h: sha('cara-muster') }])).json.items.map((i) => i.displayName), ['Cara']);
  await users.Cara.put('/me/linkedin', { url: 'https://www.linkedin.com/in/cara-neu' });
  assert.deepEqual((await match('Anna', [{ k: 'l', h: sha('cara-muster') }])).json.items, [], 'alter Schlüssel gilt nicht mehr');
  assert.equal((await match('Anna', [{ k: 'l', h: sha('cara-neu') }])).json.items.length, 1);
});

test('Treffer: nicht sich selbst, nicht Verbundene, nicht Blockierte, nicht bei verstecktem Profil', async () => {
  assert.deepEqual((await match('Ben', [{ k: 'e', h: sha('ben@example.org') }])).json.items, []);
  await users.Anna.put(`/me/blocks/${pubs.Ben}`, {});
  assert.deepEqual((await match('Anna', [{ k: 'e', h: sha('ben@example.org') }])).json.items, []);
  await users.Anna.delete(`/me/blocks/${pubs.Ben}`);
  assert.equal((await match('Anna', [{ k: 'e', h: sha('ben@example.org') }])).json.items.length, 1);
  assert.equal((await users.Anna.post(`/me/connections/${pubs.Ben}`, {})).status, 200);
  assert.deepEqual((await match('Anna', [{ k: 'e', h: sha('ben@example.org') }])).json.items, [], 'Anfrage läuft schon');
  await users.Ben.put('/me/visibility', { showProfile: false, showAttendance: false, showLeaderboard: false });
  assert.equal((await users.Ben.get('/me/visibility')).json.discoverable, false);
  assert.deepEqual((await match('Dora', [{ k: 'e', h: sha('ben@example.org') }])).json.items, []);
});

test('Auffindbar ausschalten und Eingaben prüfen', async () => {
  await users.Ben.put('/me/visibility', FLAGS);
  assert.equal((await match('Dora', [{ k: 'e', h: sha('ben@example.org') }])).json.items.length, 1);
  await users.Ben.put('/me/discoverable', { on: false });
  assert.deepEqual((await match('Dora', [{ k: 'e', h: sha('ben@example.org') }])).json.items, []);
  assert.equal((await match('Dora', [])).status, 400);
  assert.equal((await match('Dora', [{ k: 'e', h: 'ben@example.org' }])).status, 400, 'nur Hashes, nie Klartext');
  assert.equal((await match('Dora', Array.from({ length: 2001 }, (_, i) => ({ k: 'e', h: sha(String(i)) })))).status, 400);
});
