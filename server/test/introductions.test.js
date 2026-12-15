// Netzwerk Stufe J6: Vorstellen (Intro), Spec 2026-12-15-netzwerk-zielbild, Abschnitt 7c.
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
const FLAGS = { showProfile: true, showAttendance: true, showLeaderboard: false };

async function member(name, code) {
  const email = `${name.toLowerCase()}@example.org`;
  const client = await registerAndLogin(base, email, code);
  const r = await client.put('/me/public-profile', { displayName: name, bio: '', studySubject: '', city: '', goalKinds: [], styleType: null });
  assert.equal(r.status, 200, r.text);
  assert.equal((await client.put('/me/visibility', FLAGS)).status, 200);
  users[name] = client;
  ids[name] = { pub: r.json.profile.publicId, uid: uid(email) };
}
// Direkte, bestätigte Verbindung ohne Umweg über Anfragen
const link = (x, y) => {
  const [a, b] = ids[x].uid < ids[y].uid ? [ids[x].uid, ids[y].uid] : [ids[y].uid, ids[x].uid];
  db.prepare("INSERT INTO connections (user_a, user_b, requested_by, status, created_at, confirmed_at) VALUES (?, ?, ?, 'confirmed', 1, 1)").run(a, b, ids[x].uid);
};
const intro = (who, a, b, extra = {}) => users[who].post('/me/introductions', { a: ids[a].pub, b: ids[b].pub, reason: 'ziel', ...extra });

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const code = accessCodes.createCode({ label: 'G', maxUses: 50 });
  for (const n of ['Anna', 'Ben', 'Cara', 'Dora', 'Emil', 'Fritz', 'Gina']) await member(n, code.code);
  link('Anna', 'Ben'); link('Anna', 'Cara'); link('Anna', 'Dora'); link('Anna', 'Emil'); link('Anna', 'Fritz');
  link('Ben', 'Dora');
});
after(() => server.close());

test('Vorstellen: Regeln und Fehlerfälle', async () => {
  assert.equal((await intro('Anna', 'Ben', 'Gina')).status, 404, 'Gina ist kein Kontakt von Anna');
  assert.equal((await intro('Anna', 'Ben', 'Ben')).status, 404);
  assert.equal((await intro('Anna', 'Ben', 'Anna')).status, 404, 'nicht sich selbst');
  assert.equal((await intro('Anna', 'Ben', 'Cara', { reason: 'quatsch' })).status, 400);
  assert.equal((await intro('Anna', 'Ben', 'Dora')).status, 409, 'Ben und Dora sind schon vernetzt');
  assert.equal((await intro('Anna', 'Ben', 'Cara', { note: 'Schreib mir auf test@example.org' })).status, 400, 'keine Kontaktdaten');
  await users.Anna.put(`/me/blocks/${ids.Fritz.pub}`, {});
  assert.equal((await intro('Anna', 'Ben', 'Fritz')).status, 404, 'blockierte Person');
  await users.Anna.delete(`/me/blocks/${ids.Fritz.pub}`);
  assert.equal((await users.Gina.post('/me/introductions/1/accept', {})).status, 404, 'fremde Vorstellung');
});

test('Vorstellen: beide nehmen an, Verbindung, Herkunftsnotiz, XP einmal', async () => {
  const made = await intro('Anna', 'Ben', 'Cara', { reason: 'projekt', note: 'Ihr sucht beide Leute für das gleiche Projekt.' });
  assert.equal(made.status, 201, made.text);
  assert.equal((await intro('Anna', 'Cara', 'Ben')).status, 409, 'nur eine offene Vorstellung je Paar');
  const forBen = (await users.Ben.get('/me/introductions')).json.items;
  assert.equal(forBen.length, 1);
  assert.equal(forBen[0].other.displayName, 'Cara');
  assert.equal(forBen[0].introducer.displayName, 'Anna');
  assert.equal(forBen[0].note, 'Ihr sucht beide Leute für das gleiche Projekt.');
  assert.equal((await users.Anna.get('/me/introductions')).json.items.length, 0, 'Anna sieht ihre eigene nicht');
  assert.equal((await users.Ben.get('/auth/me')).json.network.incoming, 1, 'Punkt am Menü zählt Vorstellungen');
  const xpBefore = ledger.total(ids.Anna.uid);
  const first = await users.Ben.post(`/me/introductions/${forBen[0].id}/accept`, {});
  assert.equal(first.json.status, 'waiting');
  assert.equal((await users.Ben.post(`/me/introductions/${forBen[0].id}/accept`, {})).status, 404, 'nicht zweimal');
  assert.equal(ledger.total(ids.Anna.uid), xpBefore, 'noch keine XP');
  const forCara = (await users.Cara.get('/me/introductions')).json.items;
  const done = await users.Cara.post(`/me/introductions/${forCara[0].id}/accept`, {});
  assert.equal(done.json.status, 'connected');
  assert.equal(done.json.introducerAwarded, 2);
  assert.equal(ledger.total(ids.Anna.uid), xpBefore + 2);
  const contacts = (await users.Ben.get('/me/connections')).json;
  const cara = contacts.connected.find((c) => c.displayName === 'Cara');
  assert.ok(cara, 'Cara ist jetzt Kontakt');
  assert.equal(cara.note, 'Vorgestellt von Anna');
  assert.equal((await users.Ben.get('/me/introductions')).json.items.length, 0);
});

test('Vorstellen: Ablehnen bleibt unsichtbar und blockiert eine neue Vorstellung nicht dauerhaft', async () => {
  assert.equal((await intro('Anna', 'Emil', 'Cara')).status, 201);
  const forEmil = (await users.Emil.get('/me/introductions')).json.items;
  assert.equal((await users.Emil.post(`/me/introductions/${forEmil[0].id}/decline`, {})).json.status, 'declined');
  assert.equal((await users.Cara.get('/me/introductions')).json.items.length, 0, 'Cara erfährt nichts von der Absage');
  assert.equal((await users.Cara.post(`/me/introductions/${forEmil[0].id}/accept`, {})).status, 404, 'abgelehnt, nichts mehr zu tun');
  assert.equal((await intro('Anna', 'Emil', 'Cara')).status, 409, 'dieselbe Person nicht erneut vorstellen');
});

test('Vorstellen: Ablauf nach 14 Tagen, Limit je Woche', async () => {
  const made = await intro('Anna', 'Dora', 'Fritz');
  assert.equal(made.status, 201, made.text);
  db.prepare('UPDATE introductions SET created_at = ? WHERE user_a = ? OR user_b = ?').run(Date.now() - 15 * 86_400_000, ids.Fritz.uid, ids.Fritz.uid);
  assert.equal((await users.Dora.get('/me/introductions')).json.items.length, 0, 'abgelaufen');
  
  // Limit auffüllen (abgeschlossene zählen mit) und prüfen
  const pairs = [['Emil', 'Fritz'], ['Ben', 'Fritz'], ['Cara', 'Gina'], ['Dora', 'Gina'], ['Ben', 'Gina'], ['Emil', 'Gina']];
  for (const [x, y] of pairs) {
    const [a, b] = ids[x].uid < ids[y].uid ? [ids[x].uid, ids[y].uid] : [ids[y].uid, ids[x].uid];
    db.prepare("INSERT OR IGNORE INTO introductions (introducer_id, user_a, user_b, reason, status, created_at) VALUES (?, ?, ?, 'ziel', 'declined', ?)").run(ids.Anna.uid, a, b, Date.now());
  }
  assert.equal((await intro('Anna', 'Dora', 'Fritz')).status, 429);
});
