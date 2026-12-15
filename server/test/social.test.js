// Sichtbarkeit, öffentliches Profil, Wer ist dabei, Bestätigung, Melden, Blockieren (Spec 2026-12-14-sichtbarkeit).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { adminHeaders, registerAndLogin, Client } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const social = require('../src/social/attendees');
const ledger = require('../src/xp/ledger');

let server;
let base;
let a;
let b;
let c;
let eventId;
const uid = (email) => db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(require('../src/auth/crypto').emailLookup(email)).id;
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
const profile = (name, extra = {}) => ({ displayName: name, bio: 'Interessiert an Strategie', studySubject: 'BWL', city: 'Berlin', goalKinds: ['Praktikum finden'], styleType: 'netzwerker', ...extra });

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const code = accessCodes.createCode({ label: 'Test', maxUses: 50 });
  a = await registerAndLogin(base, 'a@example.org', code.code);
  b = await registerAndLogin(base, 'b@example.org', code.code);
  c = await registerAndLogin(base, 'c@example.org', code.code);
  eventId = Number(db.prepare('INSERT INTO events (title, category, start_date, status) VALUES (?, ?, ?, ?)').run('Gemeinsames Event', 'Networking', `${day}T18:00`, 'approved').lastInsertRowid);
});
after(() => server.close());

const publish = async (client, name, flags = { showProfile: true, showAttendance: true, showLeaderboard: false }) => {
  const r = await client.put('/me/public-profile', profile(name));
  assert.equal(r.status, 200, r.text);
  const v = await client.put('/me/visibility', flags);
  assert.equal(v.status, 200, v.text);
  return r.json.profile.publicId;
};

test('alles ist privat, bis ausdrücklich freigegeben; erstes Fragen wird gemerkt', async () => {
  const v = (await a.get('/me/visibility')).json;
  assert.deepEqual([v.askedAt, v.showProfile, v.showAttendance, v.showLeaderboard, v.hasProfile], [null, false, false, false, false]);
  assert.equal((await a.put('/me/visibility', { showProfile: true })).status, 400, 'ohne Profil nichts freigeben');
  const asked = (await a.post('/me/visibility/asked', {})).json;
  assert.ok(asked.askedAt);
  assert.equal(asked.showProfile, false);
});

test('Profil-Eingaben: Name, Kontaktdaten, Arbeitstyp, Zielarten', async () => {
  for (const bad of ['x', 'a'.repeat(31), 'max@example.org', '<b>x</b>', ' ', 'https://x.de']) {
    assert.equal((await a.put('/me/public-profile', profile(bad))).status, 400, bad);
  }
  assert.equal((await a.put('/me/public-profile', profile('Anna', { bio: 'Schreib mir: anna@example.org' }))).status, 400);
  assert.equal((await a.put('/me/public-profile', profile('Anna', { bio: 'mein Insta www.insta.example' }))).status, 400);
  assert.equal((await a.put('/me/public-profile', profile('Anna', { styleType: 'boss' }))).status, 400);
  assert.equal((await a.put('/me/public-profile', profile('Anna', { goalKinds: ['Weltherrschaft'] }))).status, 400);
});

test('Veröffentlichen: Anzeigename eindeutig ohne Groß/Klein, Adresse ist zufällig', async () => {
  const idA = await publish(a, 'Anna K');
  assert.match(idA, /^[a-z0-9]{12}$/);
  assert.equal((await b.put('/me/public-profile', profile('anna k'))).status, 409);
  assert.equal((await b.put('/me/public-profile', profile('ANNA-K'))).status, 409);
  const again = await a.put('/me/public-profile', profile('Anna K', { bio: 'neu' }));
  assert.equal(again.json.profile.publicId, idA, 'public_id bleibt stabil');
});

test('andere sehen das Profil nur angemeldet; Level kommt vom Server; Teilnahmen nur mit Freigabe', async () => {
  const idA = (await a.get('/me/visibility')).json.profile.publicId;
  assert.equal((await new Client(base).get(`/me/profiles/${idA}`)).status, 401);
  const p = (await b.get(`/me/profiles/${idA}`)).json;
  assert.equal(p.displayName, 'Anna K');
  assert.equal(p.level, 1);
  assert.equal(p.self, false);
  assert.ok(!('email' in p) && !('userId' in p) && !('user_id' in p));
  assert.equal(Object.keys(p).sort().join(), ['attended', 'bio', 'city', 'connection', 'displayName', 'goalKinds', 'level', 'linkedinUrl', 'projects', 'publicId', 'recommendations', 'self', 'studySubject', 'styleType'].join());
  assert.equal((await b.get('/me/profiles/zzzzzzzzzzzz')).status, 404);
  assert.equal((await b.get('/me/profiles/x')).status, 404);
});

test('Wer ist dabei: nur Freigegebene, ohne sich selbst, Zähler erst ab 3', async () => {
  const idA = (await a.get('/me/visibility')).json.profile.publicId;
  const idB = await publish(b, 'Ben');
  // c bleibt privat, trägt sich aber ein
  for (const cl of [a, b, c]) assert.equal((await cl.put(`/me/attendance/${eventId}`, { status: 'attended' })).status, 200);
  const seenByC = (await c.get(`/me/events/${eventId}/attendees`)).json;
  assert.deepEqual(seenByC.members.map((m) => m.displayName).sort(), ['Anna K', 'Ben']);
  assert.equal(seenByC.count, null, 'unter 3 sichtbaren Mitgliedern keine Zahl');
  const seenByA = (await a.get(`/me/events/${eventId}/attendees`)).json;
  assert.deepEqual(seenByA.members.map((m) => m.displayName), ['Ben'], 'ohne sich selbst, ohne den privaten c');
  assert.ok(!JSON.stringify(seenByA).match(/user|mail|c@example/i));
  assert.equal(idA.length + idB.length, 24);
});

test('Bestätigen: +10 für die bestätigte Person, +2 für die bestätigende, nur einmal', async () => {
  const idB = (await b.get('/me/visibility')).json.profile.publicId;
  const idA = (await a.get('/me/visibility')).json.profile.publicId;
  const before = { a: ledger.total(uid('a@example.org')), b: ledger.total(uid('b@example.org')) };
  const ok = await a.post(`/me/events/${eventId}/attendees/${idB}/confirm`, {});
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ledger.total(uid('b@example.org')), before.b + 10);
  assert.equal(ledger.total(uid('a@example.org')), before.a + 2);
  assert.equal((await a.post(`/me/events/${eventId}/attendees/${idB}/confirm`, {})).status, 409);
  assert.equal(ledger.total(uid('b@example.org')), before.b + 10, 'keine zweite Gutschrift');
  assert.equal((await a.post(`/me/events/${eventId}/attendees/${idA}/confirm`, {})).status, 400, 'nicht sich selbst');
  const list = (await b.get('/me/attendance')).json.items.find((i) => i.eventId === eventId);
  assert.equal(list.confirmations, 1);
  const seen = (await a.get(`/me/events/${eventId}/attendees`)).json.members[0];
  assert.deepEqual([seen.confirmedByMe, seen.canConfirm], [true, false]);
});

test('Bestätigen verlangt eigene Teilnahme "war dabei" und ein freigegebenes Gegenüber', async () => {
  const idA = (await a.get('/me/visibility')).json.profile.publicId;
  const out = Number(db.prepare('INSERT INTO events (title, category, start_date, status) VALUES (?, ?, ?, ?)').run('Zweites Event', 'Karriere', `${day}T10:00`, 'approved').lastInsertRowid);
  assert.equal((await a.put(`/me/attendance/${out}`, { status: 'attended' })).status, 200);
  assert.equal((await c.put(`/me/attendance/${out}`, { status: 'going' })).status, 200);
  assert.equal((await c.post(`/me/events/${out}/attendees/${idA}/confirm`, {})).status, 400, 'nur Zusage zählt nicht');
  assert.equal((await b.post(`/me/events/${out}/attendees/${idA}/confirm`, {})).status, 400, 'b war dort nicht');
  assert.equal((await b.post(`/me/events/${eventId}/attendees/nicht-vorhanden/confirm`, {})).status, 404);
});

test('höchstens 10 Bestätigungen je Event und 10 XP Bestätigungs-Bonus je Woche', () => {
  const evt = Number(db.prepare('INSERT INTO events (title, category, start_date, status) VALUES (?, ?, ?, ?)').run('Großes Event', 'Karriere', `${day}T10:00`, 'approved').lastInsertRowid);
  const mk = (n) => {
    const id = Number(db.prepare("INSERT INTO users (email_enc, email_hmac, status, created_at) VALUES ('x', ?, 'active', 1)").run(crypto.randomUUID()).lastInsertRowid);
    db.prepare("INSERT INTO attendances (user_id, event_id, status, event_title, event_start, created_at, attended_at) VALUES (?, ?, 'attended', 't', ?, 1, 1)").run(id, evt, day);
    db.prepare('INSERT INTO member_visibility (user_id, asked_at, show_profile, show_attendance, updated_at) VALUES (?, 1, 1, 1, 1)').run(id);
    const pid = `pppppppppp${String(n).padStart(2, '0')}`;
    db.prepare("INSERT INTO public_profiles (user_id, public_id, display_name, display_name_key, updated_at) VALUES (?, ?, ?, ?, 1)").run(id, pid, `M${n}`, `m${n}`);
    return { id, pid };
  };
  const viewer = mk(0);
  const others = Array.from({ length: 11 }, (_, i) => mk(i + 1));
  let given = 0;
  for (const o of others.slice(0, 10)) given += social.confirm(viewer.id, evt, o.pid).awarded;
  assert.equal(given, 10, 'nach 5 Bestätigungen ist die Wochengrenze von 10 XP erreicht');
  assert.throws(() => social.confirm(viewer.id, evt, others[10].pid), (e) => e.status === 429);
});

test('Blockieren: gegenseitig unsichtbar, auch bei Wer ist dabei und Bestätigung', async () => {
  const idB = (await b.get('/me/visibility')).json.profile.publicId;
  assert.equal((await c.get(`/me/profiles/${idB}`)).status, 200);
  assert.equal((await b.put('/me/blocks/' + (await publish(c, 'Cleo')), {})).status, 200);
  const idC = (await c.get('/me/visibility')).json.profile.publicId;
  assert.equal((await c.get(`/me/profiles/${idB}`)).status, 404);
  assert.equal((await b.get(`/me/profiles/${idC}`)).status, 404);
  assert.ok(!(await b.get(`/me/events/${eventId}/attendees`)).json.members.some((m) => m.displayName === 'Cleo'));
  assert.ok(!(await c.get(`/me/events/${eventId}/attendees`)).json.members.some((m) => m.displayName === 'Ben'));
  assert.equal((await c.post(`/me/events/${eventId}/attendees/${idB}/confirm`, {})).status, 404);
  assert.equal((await b.get('/me/blocks')).json.items[0].displayName, 'Cleo');
  assert.equal((await b.delete(`/me/blocks/${idC}`)).status, 200);
  assert.equal((await b.get(`/me/profiles/${idC}`)).status, 200);
  assert.equal((await b.put(`/me/blocks/${(await b.get('/me/visibility')).json.profile.publicId}`, {})).status, 400, 'nicht sich selbst');
});

test('Melden: Gründe, Wiederholung folgenlos, Admin sieht und blendet aus', async () => {
  const idC = (await c.get('/me/visibility')).json.profile.publicId;
  assert.equal((await a.post('/me/reports', { kind: 'profile', id: idC, reason: 'blabla' })).status, 400);
  assert.equal((await a.post('/me/reports', { kind: 'profile', id: 'zzzzzzzzzzzz', reason: 'spam' })).status, 404);
  assert.equal((await a.post('/me/reports', { kind: 'profile', id: idC, reason: 'spam' })).status, 200);
  assert.equal((await a.post('/me/reports', { kind: 'profile', id: idC, reason: 'spam' })).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 1);
  assert.equal((await new Client(base).get('/auth/../admin/access/reports')).status, 401);
  const admin = new Client(base);
  const list = await admin.get('/admin/access/reports', { headers: adminHeaders });
  assert.equal(list.status, 200);
  assert.equal(list.json[0].displayName, 'Cleo');
  assert.equal((await admin.post(`/admin/access/profiles/${idC}/hide`, {}, { headers: adminHeaders })).status, 200);
  assert.equal((await a.get(`/me/profiles/${idC}`)).status, 404, 'ausgeblendet');
  assert.ok(!(await a.get(`/me/events/${eventId}/attendees`)).json.members.some((m) => m.displayName === 'Cleo'));
  assert.equal((await admin.post(`/admin/access/reports/${list.json[0].id}/handle`, {}, { headers: adminHeaders })).status, 200);
  assert.equal((await admin.post(`/admin/access/profiles/${idC}/unhide`, {}, { headers: adminHeaders })).status, 200);
  assert.equal((await a.get(`/me/profiles/${idC}`)).status, 200);
});

test('Veröffentlichung widerrufen macht alles wieder privat', async () => {
  const idC = (await c.get('/me/visibility')).json.profile.publicId;
  assert.equal((await c.delete('/me/public-profile')).status, 204);
  assert.equal((await a.get(`/me/profiles/${idC}`)).status, 404);
  const v = (await c.get('/me/visibility')).json;
  assert.deepEqual([v.showProfile, v.showAttendance, v.hasProfile, v.profile], [false, false, false, null]);
});

test('Profil ausblenden ohne Profil-Freigabe: Teilnahme-Freigabe wirkt nicht allein', async () => {
  const v = await b.put('/me/visibility', { showProfile: false, showAttendance: true, showLeaderboard: true });
  assert.deepEqual([v.json.showProfile, v.json.showAttendance, v.json.showLeaderboard], [false, false, false]);
  const idB = (await b.get('/me/visibility')).json.profile.publicId;
  assert.equal((await a.get(`/me/profiles/${idB}`)).status, 404);
});

test('Export und Löschen: eigene Daten enthalten, danach nichts mehr in den Tabellen', async () => {
  const exp = (await a.get('/auth/me/export')).json;
  assert.equal(exp.publicProfile.displayName, 'Anna K');
  assert.ok(Array.isArray(exp.confirmationsGiven) && exp.confirmationsGiven.length >= 1);
  const id = uid('a@example.org');
  assert.equal((await a.delete('/auth/me')).status, 204);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name);
  for (const t of tables) {
    for (const col of db.prepare(`PRAGMA table_info(${t})`).all().map((x) => x.name).filter((n) => ['user_id', 'confirmer_user_id', 'blocked_user_id', 'reporter_user_id'].includes(n))) {
      assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?`).get(id).n, 0, `${t}.${col}`);
    }
  }
});

test('Ausgeblendetes Profil lässt sich nicht durch Löschen und Neuanlegen umgehen', async () => {
  const profiles = require('../src/social/publicProfile');
  const moderation = require('../src/social/moderation');
  const db = require('../src/db/index');
  const u = Number(db.prepare("INSERT INTO users (email_enc, email_hmac, status, created_at) VALUES ('x', ?, 'active', 1)").run(require('node:crypto').randomUUID()).lastInsertRowid);
  const p = profiles.upsert(u, { displayName: 'Sperrtest', bio: '', studySubject: '', city: '', styleType: null, goalKinds: [] });
  moderation.setHidden(p.publicId, true);
  profiles.remove(u);
  const again = profiles.upsert(u, { displayName: 'Sperrtest', bio: '', studySubject: '', city: '', styleType: null, goalKinds: [] });
  assert.equal(again.publicId, p.publicId);
  assert.equal(again.hiddenByAdmin, true);
});
