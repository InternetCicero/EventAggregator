// Netzwerk Stufe J7: Warme Wege (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 7d).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const ledger = require('../src/xp/ledger');
const { emailLookup } = require('../src/auth/crypto');

let server;
let base;
const users = {};
const ids = {};
const uid = (email) => db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(emailLookup(email)).id;
const FLAGS = { showProfile: true, showAttendance: false, showLeaderboard: false };

async function member(name, code) {
  const email = `${name.toLowerCase()}@example.org`;
  const client = await registerAndLogin(base, email, code);
  const r = await client.put('/me/public-profile', { displayName: name, bio: '', studySubject: '', city: '', goalKinds: [], styleType: null });
  assert.equal(r.status, 200, r.text);
  await client.put('/me/visibility', FLAGS);
  users[name] = client;
  ids[name] = { pub: r.json.profile.publicId, uid: uid(email) };
}
const link = (x, y) => {
  const [a, b] = ids[x].uid < ids[y].uid ? [ids[x].uid, ids[y].uid] : [ids[y].uid, ids[x].uid];
  db.prepare("INSERT INTO connections (user_a, user_b, requested_by, status, created_at, confirmed_at) VALUES (?, ?, ?, 'confirmed', 1, 1)").run(a, b, ids[x].uid);
};
const ask = (who, via, target, extra = {}) => users[who].post('/me/introduction-requests', { introducer: ids[via].pub, target: ids[target].pub, reason: 'ziel', ...extra });
const on = (name) => users[name].put('/me/reachable', { on: true });

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const code = accessCodes.createCode({ label: 'G', maxUses: 50 });
  for (const n of ['Anna', 'Ben', 'Cara', 'Dora', 'Emil']) await member(n, code.code);
  link('Anna', 'Ben'); link('Ben', 'Dora'); link('Anna', 'Cara'); link('Cara', 'Dora'); link('Anna', 'Emil');
});
after(() => server.close());

test('Ohne Einstellung gibt es keine Wege, auf beiden Seiten nötig', async () => {
  assert.deepEqual((await users.Anna.get(`/me/profiles/${ids.Dora.pub}/paths`)).json.items, []);
  assert.equal((await users.Anna.get('/me/visibility')).json.reachable, false);
  await on('Anna');
  assert.deepEqual((await users.Anna.get(`/me/profiles/${ids.Dora.pub}/paths`)).json.items, [], 'Dora hat es nicht eingeschaltet');
  assert.equal((await ask('Anna', 'Ben', 'Dora')).status, 404);
  await on('Dora');
  const p = (await users.Anna.get(`/me/profiles/${ids.Dora.pub}/paths`)).json.items.map((x) => x.displayName).sort();
  assert.deepEqual(p, ['Ben', 'Cara']);
  assert.deepEqual((await users.Anna.get(`/me/profiles/${ids.Emil.pub}/paths`)).json.items, [], 'Emil: kein gemeinsamer Kontakt und nicht erreichbar');
});

test('Bitte, Entscheidung des Vermittlers, dann Vorstellen wie in J6', async () => {
  assert.equal((await ask('Anna', 'Emil', 'Dora')).status, 404, 'Emil kennt Dora nicht');
  assert.equal((await ask('Anna', 'Ben', 'Dora', { reason: 'x' })).status, 400);
  assert.equal((await ask('Anna', 'Ben', 'Dora', { note: 'Mail an a@example.org' })).status, 400);
  const made = await ask('Anna', 'Ben', 'Dora', { reason: 'projekt', note: 'Wir suchen Leute fürs gleiche Projekt.' });
  assert.equal(made.status, 201, made.text);
  assert.equal((await ask('Anna', 'Cara', 'Dora')).status, 409, 'nur eine offene Bitte je Person');
  const forBen = (await users.Ben.get('/me/introduction-requests')).json.items;
  assert.equal(forBen.length, 1);
  assert.equal(forBen[0].requester.displayName, 'Anna');
  assert.equal(forBen[0].target.displayName, 'Dora');
  assert.equal(forBen[0].note, 'Wir suchen Leute fürs gleiche Projekt.');
  assert.equal((await users.Ben.get('/auth/me')).json.network.incoming, 1);
  assert.equal((await users.Cara.get('/me/introduction-requests')).json.items.length, 0, 'andere sehen sie nicht');
  assert.equal((await users.Cara.post(`/me/introduction-requests/${forBen[0].id}/accept`, {})).status, 404, 'nur der Vermittler');
  assert.equal((await users.Ben.post(`/me/introduction-requests/${forBen[0].id}/accept`, {})).json.status, 'accepted');
  assert.equal((await users.Anna.get('/me/introductions')).json.items.length, 0, 'Anna hat mit der Bitte schon zugestimmt');
  const forDora = (await users.Dora.get('/me/introductions')).json.items;
  assert.equal(forDora.length, 1);
  assert.equal(forDora[0].introducer.displayName, 'Ben');
  assert.equal(forDora[0].other.displayName, 'Anna');
  const xp = ledger.total(ids.Ben.uid);
  const done = await users.Dora.post(`/me/introductions/${forDora[0].id}/accept`, {});
  assert.equal(done.json.status, 'connected');
  assert.equal(ledger.total(ids.Ben.uid), xp + 2, 'Vermittler bekommt XP');
  const contacts = (await users.Anna.get('/me/connections')).json.connected;
  assert.equal(contacts.find((c) => c.displayName === 'Dora').note, 'Vorgestellt von Ben');
  assert.deepEqual((await users.Anna.get(`/me/profiles/${ids.Dora.pub}/paths`)).json.items, [], 'verbunden: kein Weg mehr nötig');
});

test('Ablehnen bleibt unsichtbar; Ablauf; Limit; Ausschalten beendet die Wege', async () => {
  await on('Emil');
  link('Emil', 'Cara');
  assert.equal((await ask('Emil', 'Cara', 'Dora')).status, 201, 'Emil–Cara–Dora');
  const req = (await users.Cara.get('/me/introduction-requests')).json.items[0];
  assert.equal((await users.Cara.post(`/me/introduction-requests/${req.id}/decline`, {})).json.status, 'declined');
  assert.equal((await users.Dora.get('/me/introductions')).json.items.length, 0, 'Dora erfährt nichts');
  assert.equal((await users.Emil.get('/me/introductions')).json.items.length, 0);
  assert.equal((await ask('Emil', 'Cara', 'Dora')).status, 201, 'nach einer Absage darf man später erneut bitten');
  db.prepare('UPDATE intro_requests SET created_at = ? WHERE requester_id = ?').run(Date.now() - 15 * 86_400_000, ids.Emil.uid);
  assert.equal((await users.Cara.get('/me/introduction-requests')).json.items.length, 0, 'abgelaufen');
  for (let i = 0; i < 5; i++) db.prepare("INSERT INTO intro_requests (requester_id, introducer_id, target_id, reason, status, created_at) VALUES (?, ?, ?, 'ziel', 'declined', ?)").run(ids.Emil.uid, ids.Cara.uid, ids.Dora.uid, Date.now());
  assert.equal((await ask('Emil', 'Cara', 'Dora')).status, 429);
  db.prepare('DELETE FROM intro_requests WHERE requester_id = ?').run(ids.Emil.uid);
  assert.equal((await users.Dora.put('/me/reachable', { on: false })).json.reachable, false);
  assert.deepEqual((await users.Emil.get(`/me/profiles/${ids.Dora.pub}/paths`)).json.items, []);
  assert.equal((await ask('Emil', 'Cara', 'Dora')).status, 404);
});

test('Erreichbar einschalten braucht ein freigegebenes Profil', async () => {
  const code = accessCodes.createCode({ label: 'H', maxUses: 5 });
  const c = await registerAndLogin(base, 'ohne@example.org', code.code);
  assert.equal((await c.put('/me/reachable', { on: true })).status, 400);
});
