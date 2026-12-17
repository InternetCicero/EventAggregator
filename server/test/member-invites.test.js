// Netzwerk Stufe J8: Einladungen durch Mitglieder (5 insgesamt, ab Level 2).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { registerAndLogin, adminHeaders, Client } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const ledger = require('../src/xp/ledger');
const { emailLookup } = require('../src/auth/crypto');

let server;
let base;
let anna;
let annaId;
const uid = (email) => db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(emailLookup(email)).id;
const boost = (userId, xp) => db.prepare("INSERT INTO xp_ledger (user_id, kind, ref, points, created_at) VALUES (?, 'attend', ?, ?, 1)").run(userId, `boost-${Math.random()}`, xp);

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const group = accessCodes.createCode({ label: 'Karrieremesse', maxUses: 50 });
  anna = await registerAndLogin(base, 'anna@example.org', group.code);
  annaId = uid('anna@example.org');
});
after(() => server.close());

test('unter Level 2 kein Einladen, Übersicht zeigt es', async () => {
  const s = await anna.get('/me/member-invites');
  assert.equal(s.status, 200);
  assert.equal(s.json.eligible, false);
  assert.equal(s.json.quota, 5);
  assert.equal(s.json.left, 5);
  const r = await anna.post('/me/member-invites', {});
  assert.equal(r.status, 403);
});

test('ab Level 2: genau 5 Einladungen, Zurückziehen gibt den Platz zurück', async () => {
  boost(annaId, 30);
  const codes = [];
  for (let i = 0; i < 5; i++) {
    const r = await anna.post('/me/member-invites', {});
    assert.equal(r.status, 201, r.text);
    codes.push(r.json);
  }
  assert.equal((await anna.post('/me/member-invites', {})).status, 409);
  const s = await anna.get('/me/member-invites');
  assert.equal(s.json.left, 0);
  assert.equal(s.json.items.length, 5);
  assert.ok(s.json.items.every((i) => i.state === 'offen' && /^[A-Z2-9]{4}(-[A-Z2-9]{4}){2}$/.test(i.code)));
  assert.equal((await anna.delete(`/me/member-invites/${codes[0].id}`)).status, 200);
  assert.equal((await anna.get('/me/member-invites')).json.left, 1);
  assert.equal(accessCodes.findUsable(codes[0].code), null);
  assert.equal((await anna.post('/me/member-invites', {})).status, 201);
});

test('Admin-Liste zeigt keine Mitglieder-Einladungen; Kontingent und Sperren', async () => {
  const admin = new Client(base);
  const list = await admin.get('/admin/access/codes', { headers: adminHeaders });
  assert.equal(list.status, 200);
  assert.ok(list.json.every((c) => c.label !== 'Einladung eines Mitglieds'));
  assert.equal((await admin.put(`/admin/access/users/${annaId}/invite-quota`, { quota: 7 }, { headers: adminHeaders })).status, 200);
  assert.equal((await anna.get('/me/member-invites')).json.quota, 7);
  assert.equal((await admin.put(`/admin/access/users/${annaId}/invite-quota`, { quota: -1 }, { headers: adminHeaders })).status, 400);
});

test('Einladung einlösen: Herkunft der einladenden Person, XP, Vorschlag zum Vernetzen, Name erst nach Verbindung', async () => {
  const open = (await anna.get('/me/member-invites')).json.items.find((i) => i.state === 'offen');
  const ben = await registerAndLogin(base, 'ben@example.org', open.code);
  const benId = uid('ben@example.org');
  const row = db.prepare('SELECT origin_label, origin_code_id, invited_by FROM users WHERE id = ?').get(benId);
  const annaRow = db.prepare('SELECT origin_label, origin_code_id FROM users WHERE id = ?').get(annaId);
  assert.equal(row.origin_label, 'Karrieremesse');
  assert.equal(row.origin_code_id, annaRow.origin_code_id);
  assert.equal(row.invited_by, annaId);
  assert.equal(ledger.sinceKind(annaId, 'invite_joined', 0), 5);
  const s = await anna.get('/me/member-invites');
  assert.equal(s.json.items.find((i) => i.id === open.id).state, 'eingeloest');
  assert.equal(s.json.items.find((i) => i.id === open.id).member, undefined);
  // einmal nutzbar
  assert.equal(accessCodes.findUsable(open.code), null);
  // eine eingelöste Einladung lässt sich nicht zurückziehen
  assert.equal((await anna.delete(`/me/member-invites/${open.id}`)).status, 409);
  // Vorschläge: beide sichtbar, damit der Vorschlag erscheint
  for (const [c, n] of [[anna, 'Anna'], [ben, 'Ben']]) {
    await c.put('/me/public-profile', { displayName: n, bio: '', studySubject: '', city: '', goalKinds: [], styleType: null });
    await c.put('/me/visibility', { showProfile: true, showAttendance: false, showLeaderboard: false });
  }
  const sug = await ben.get('/me/suggestions');
  assert.equal(sug.json.items[0].displayName, 'Anna');
  assert.equal(sug.json.items[0].invited, true);
  // nach der Verbindung sieht Anna, wer es war
  const [a, b] = annaId < benId ? [annaId, benId] : [benId, annaId];
  db.prepare("INSERT INTO connections (user_a, user_b, requested_by, status, created_at, confirmed_at) VALUES (?, ?, ?, 'confirmed', 1, 1)").run(a, b, annaId);
  const after2 = await anna.get('/me/member-invites');
  assert.equal(after2.json.items.find((i) => i.id === open.id).member.displayName, 'Ben');
});
