// Vernetzen und Rangliste (Spec 2026-12-14-vernetzen-rangliste).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const ledger = require('../src/xp/ledger');
const connections = require('../src/social/connections');
const { emailLookup } = require('../src/auth/crypto');

let server;
let base;
const users = {};
const ids = {};
const uid = (email) => db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(emailLookup(email)).id;
const profile = (name) => ({ displayName: name, bio: '', studySubject: '', city: '', goalKinds: [], styleType: null });

async function member(name, code, flags = { showProfile: true, showAttendance: false, showLeaderboard: true }) {
  const email = `${name.toLowerCase()}@example.org`;
  const client = await registerAndLogin(base, email, code);
  const r = await client.put('/me/public-profile', profile(name));
  assert.equal(r.status, 200, r.text);
  assert.equal((await client.put('/me/visibility', flags)).status, 200);
  users[name] = client;
  ids[name] = { pub: r.json.profile.publicId, uid: uid(email) };
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const g1 = accessCodes.createCode({ label: 'Gruppe1', maxUses: 50 });
  const g2 = accessCodes.createCode({ label: 'Gruppe2', maxUses: 50 });
  await member('Anna', g1.code);
  await member('Ben', g1.code);
  await member('Cara', g2.code);
  await member('Dora', g1.code, { showProfile: true, showAttendance: false, showLeaderboard: false });
});
after(() => server.close());

test('Anfrage, Bestätigung, XP je Seite genau einmal', async () => {
  const r = await users.Anna.post(`/me/connections/${ids.Ben.pub}`, {});
  assert.equal(r.json.status, 'pending_out');
  assert.equal((await users.Anna.post(`/me/connections/${ids.Ben.pub}`, {})).status, 409, 'doppelte Anfrage');
  assert.equal((await users.Ben.get('/me/connections')).json.incoming.length, 1);
  assert.equal((await users.Anna.get('/me/connections')).json.outgoing.length, 1);
  assert.equal((await users.Anna.post(`/me/connections/${ids.Ben.pub}/accept`, {})).status, 404, 'Anfragende Seite kann nicht selbst bestätigen');
  const before = [ledger.total(ids.Anna.uid), ledger.total(ids.Ben.uid)];
  const ok = await users.Ben.post(`/me/connections/${ids.Anna.pub}/accept`, {});
  assert.equal(ok.json.status, 'connected');
  assert.equal(ledger.total(ids.Anna.uid), before[0] + 5);
  assert.equal(ledger.total(ids.Ben.uid), before[1] + 5);
  assert.equal((await users.Ben.post(`/me/connections/${ids.Anna.pub}/accept`, {})).status, 404, 'nicht zweimal');
  // Trennen und erneut vernetzen bringt keine neuen XP
  assert.equal((await users.Anna.delete(`/me/connections/${ids.Ben.pub}`)).status, 200);
  await users.Anna.post(`/me/connections/${ids.Ben.pub}`, {});
  await users.Ben.post(`/me/connections/${ids.Anna.pub}/accept`, {});
  assert.equal(ledger.total(ids.Anna.uid), before[0] + 5);
  const list = (await users.Anna.get('/me/connections')).json;
  assert.deepEqual(list.connected.map((c) => c.displayName), ['Ben']);
});

test('Gegenseitige Anfragen verbinden sofort; Ablehnen bleibt für die andere Seite unsichtbar', async () => {
  await users.Cara.post(`/me/connections/${ids.Dora.pub}`, {});
  const mutual = await users.Dora.post(`/me/connections/${ids.Cara.pub}`, {});
  assert.equal(mutual.json.status, 'connected');
  await users.Anna.post(`/me/connections/${ids.Cara.pub}`, {});
  assert.equal((await users.Cara.post(`/me/connections/${ids.Anna.pub}/decline`, {})).status, 200);
  const view = await users.Anna.get(`/me/profiles/${ids.Cara.pub}`);
  assert.equal(view.json.connection, 'pending_out', 'Ablehnung wird nicht verraten');
  assert.equal((await users.Anna.get('/me/connections')).json.outgoing.length, 0);
  assert.equal((await users.Anna.post(`/me/connections/${ids.Cara.pub}`, {})).status, 409);
});

test('Anfragen nur an sichtbare Profile; Blockieren löst und verhindert', async () => {
  const hidden = await registerAndLogin(base, 'hidden@example.org', accessCodes.createCode({ label: 'H', maxUses: 5 }).code);
  const r = await hidden.put('/me/public-profile', profile('Heimlich'));
  assert.equal((await users.Anna.post(`/me/connections/${r.json.profile.publicId}`, {})).status, 404, 'nicht freigegeben');
  assert.equal((await users.Anna.post('/me/connections/zzzzzzzzzzzz', {})).status, 404);
  assert.equal((await users.Anna.post(`/me/connections/${ids.Anna.pub}`, {})).status, 404, 'nicht an sich selbst');
  await users.Ben.put(`/me/blocks/${ids.Anna.pub}`, {});
  assert.equal((await users.Anna.get('/me/connections')).json.connected.length, 0, 'geblockt: nicht mehr in der Liste');
  assert.equal((await users.Anna.post(`/me/connections/${ids.Ben.pub}`, {})).status, 404);
  await users.Ben.delete(`/me/blocks/${ids.Anna.pub}`);
});

test('Grenzen: Anfragen je Tag und offene Anfragen', () => {
  const now = Date.now();
  const mk = (n) => Number(db.prepare("INSERT INTO users (email_enc, email_hmac, status, created_at) VALUES ('x', ?, 'active', 1)").run(`synth-${n}`).lastInsertRowid);
  const me = ids.Ben.uid;
  for (let i = 0; i < 10; i += 1) {
    const o = mk(i);
    const [x, y] = me < o ? [me, o] : [o, me];
    db.prepare("INSERT INTO connections (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, 'pending', ?)").run(x, y, me, now - 1000);
    db.prepare('INSERT INTO connection_log (user_id, created_at) VALUES (?, ?)').run(me, now - 1000);
  }
  assert.throws(() => connections.request(me, ids.Dora.pub, now), /Höchstens 10 Anfragen/);
  assert.equal(connections.request(me, ids.Dora.pub, now + 2 * 86_400_000).status, 'pending_out', 'am Folgetag wieder möglich');
});

test('Rangliste: nur Freigegebene, Gruppe getrennt, eigener Rang nur für einen selbst', async () => {
  const all = (await users.Anna.get('/me/leaderboard?scope=alle&period=gesamt')).json;
  const names = all.entries.map((e) => e.displayName);
  assert.ok(names.includes('Anna') && names.includes('Ben'));
  assert.ok(!names.includes('Dora'), 'Dora hat die Rangliste nicht freigegeben');
  assert.ok(all.entries.every((e) => e.rank >= 1 && typeof e.xp === 'number'));
  assert.ok(all.me.rank >= 1);
  const group = (await users.Anna.get('/me/leaderboard?scope=gruppe&period=gesamt')).json;
  assert.ok(!group.entries.some((e) => e.displayName === 'Cara'), 'andere Gruppe');
  const dora = (await users.Dora.get('/me/leaderboard?scope=alle&period=gesamt')).json;
  assert.equal(dora.me, null, 'ohne Freigabe kein Rang');
  assert.ok(!dora.entries.some((e) => e.displayName === 'Dora'));
  assert.equal((await users.Anna.get('/me/leaderboard?scope=x')).status, 400);
  const keys = Object.keys(all.entries[0]).sort();
  assert.deepEqual(keys, ['displayName', 'level', 'publicId', 'rank', 'self', 'xp']);
});

test('Wochenwertung zählt nur die letzten sieben Tage; Ausblenden entfernt aus der Rangliste', async () => {
  db.prepare("UPDATE xp_ledger SET created_at = 1 WHERE user_id = ?").run(ids.Ben.uid);
  const week = (await users.Anna.get('/me/leaderboard?scope=alle&period=woche')).json;
  assert.ok(!week.entries.some((e) => e.displayName === 'Ben'));
  require('../src/social/moderation').setHidden(ids.Anna.pub, true);
  const after = (await users.Ben.get('/me/leaderboard?scope=alle&period=gesamt')).json;
  assert.ok(!after.entries.some((e) => e.displayName === 'Anna'));
  require('../src/social/moderation').setHidden(ids.Anna.pub, false);
});

test('Konto löschen entfernt Kontakte; Export enthält sie', async () => {
  const exp = (await users.Anna.get('/auth/me/export')).json;
  assert.ok('connections' in exp);
  const del = await users.Cara.delete('/auth/me');
  assert.ok([200, 204].includes(del.status), String(del.status));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM connections WHERE user_a = ? OR user_b = ?').get(ids.Cara.uid, ids.Cara.uid).n, 0);
});
