// Einladungslinks/QR zum Vernetzen, Notizen, Rangliste "Kontakte" (Spec 2026-12-15-netzwerk-zielbild, Stufe J1).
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
  const code = accessCodes.createCode({ label: 'Gruppe', maxUses: 50 });
  for (const n of ['Anna', 'Ben', 'Cara', 'Dora']) await member(n, code.code);
  await member('Privat', code.code, { showProfile: false, showAttendance: false, showLeaderboard: false });
});
after(() => server.close());

test('Persönlicher Code: einmalig, Notiz für beide Seiten, XP wie bei Anfragen', async () => {
  const made = await users.Anna.post('/me/invites', { mode: 'personal', note: 'Beim Kaffee nach der Vorlesung' });
  assert.equal(made.status, 201, made.text);
  const { token, maxUses, expiresAt } = made.json;
  assert.match(token, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(maxUses, 1);
  assert.ok(expiresAt > Date.now() + 13 * 86_400_000);
  const prev = await users.Ben.get(`/me/invites/${token}`);
  assert.equal(prev.json.inviter.displayName, 'Anna');
  assert.equal(prev.json.note, 'Beim Kaffee nach der Vorlesung');
  const before = [ledger.total(ids.Anna.uid), ledger.total(ids.Ben.uid)];
  const ok = await users.Ben.post(`/me/invites/${token}/redeem`, {});
  assert.equal(ok.json.status, 'connected');
  assert.equal(ledger.total(ids.Anna.uid), before[0] + 5);
  assert.equal(ledger.total(ids.Ben.uid), before[1] + 5);
  const a = (await users.Anna.get('/me/connections')).json.connected.find((c) => c.displayName === 'Ben');
  const b = (await users.Ben.get('/me/connections')).json.connected.find((c) => c.displayName === 'Anna');
  assert.equal(a.note, 'Beim Kaffee nach der Vorlesung');
  assert.equal(b.note, 'Beim Kaffee nach der Vorlesung');
  assert.equal((await users.Cara.post(`/me/invites/${token}/redeem`, {})).status, 404, 'einmalig verbraucht');
  assert.equal((await users.Cara.get(`/me/invites/${token}`)).status, 404);
});

test('Notiz ist verschlüsselt, nur für den Schreibenden, änderbar und ohne Kontaktdaten', async () => {
  const raw = db.prepare('SELECT note_enc FROM connection_notes WHERE user_id = ?').get(ids.Anna.uid).note_enc;
  assert.ok(!raw.includes('Kaffee'));
  assert.equal((await users.Ben.put(`/me/connections/${ids.Anna.pub}/note`, { note: 'Mein eigener Satz' })).json.note, 'Mein eigener Satz');
  const a = (await users.Anna.get('/me/connections')).json.connected.find((c) => c.displayName === 'Ben');
  assert.equal(a.note, 'Beim Kaffee nach der Vorlesung', 'die Notiz der anderen Seite bleibt unberührt');
  assert.equal((await users.Ben.put(`/me/connections/${ids.Anna.pub}/note`, { note: 'ruf an: 0176 12345678' })).status, 400);
  assert.equal((await users.Ben.put(`/me/connections/${ids.Anna.pub}/note`, { note: 'mehr unter www.beispiel.de' })).status, 400);
  assert.equal((await users.Ben.put(`/me/connections/${ids.Cara.pub}/note`, { note: 'x' })).status, 404, 'nur bei Verbundenen');
  assert.equal((await users.Ben.put(`/me/connections/${ids.Anna.pub}/note`, { note: '' })).json.note, '');
});

test('Event-Code: 24 Stunden, mehrere Scans, eigene Notiz beim Scannen, Zähler, vorzeitig beenden', async () => {
  const made = await users.Cara.post('/me/invites', { mode: 'event', note: 'Karrieremesse TU, 15.12.' });
  assert.equal(made.json.maxUses, 200);
  assert.ok(made.json.expiresAt <= Date.now() + 24 * 3_600_000 + 1000);
  const { token, id } = made.json;
  assert.equal((await users.Anna.post(`/me/invites/${token}/redeem`, {})).json.status, 'connected');
  const own = await users.Dora.post(`/me/invites/${token}/redeem`, { note: 'Am Stand von Firma X' });
  assert.equal(own.json.status, 'connected');
  const cara = (await users.Cara.get('/me/connections')).json.connected;
  assert.deepEqual(cara.map((c) => c.note).sort(), ['Karrieremesse TU, 15.12.', 'Karrieremesse TU, 15.12.']);
  const dora = (await users.Dora.get('/me/connections')).json.connected.find((c) => c.displayName === 'Cara');
  assert.equal(dora.note, 'Am Stand von Firma X');
  assert.equal((await users.Anna.post(`/me/invites/${token}/redeem`, {})).status, 409, 'schon vernetzt, keine zweite Nutzung');
  const mine = (await users.Cara.get('/me/invites')).json.items.find((i) => i.id === id);
  assert.equal(mine.uses, 2);
  assert.equal(mine.token, token, 'Besitzer kann den QR erneut anzeigen');
  assert.equal((await users.Ben.delete(`/me/invites/${id}`)).status, 404, 'nur der Besitzer beendet');
  assert.equal((await users.Cara.delete(`/me/invites/${id}`)).status, 200);
  assert.equal((await users.Ben.post(`/me/invites/${token}/redeem`, {})).status, 404, 'beendet');
});

test('Ablauf und Format: abgelaufene und erfundene Codes verraten nichts', async () => {
  const made = await users.Dora.post('/me/invites', { mode: 'event', note: '' });
  db.prepare('UPDATE invites SET expires_at = ? WHERE id = ?').run(Date.now() - 1000, made.json.id);
  const gone = await users.Ben.post(`/me/invites/${made.json.token}/redeem`, {});
  const fake = await users.Ben.post('/me/invites/AAAAAAAAAAAAAAAAAAAAAA/redeem', {});
  const bad = await users.Ben.get('/me/invites/zu-kurz');
  assert.deepEqual([gone.status, fake.status, bad.status], [404, 404, 404]);
  assert.equal(gone.text, fake.text, 'gleiche Antwort für abgelaufen und unbekannt');
  assert.ok(!(await users.Ben.get('/me/invites')).json.items.some((i) => i.token === made.json.token), 'fremde Codes nie in der eigenen Liste');
});

test('Grenzen: höchstens 3 aktive Codes, nur mit sichtbarem Profil, nur Mitglieder, nicht der eigene Code', async () => {
  assert.equal((await users.Privat.post('/me/invites', { mode: 'personal' })).status, 403, 'ohne freigegebenes Profil kein Code');
  assert.equal((await users.Ben.post('/me/invites', { mode: 'sonst' })).status, 400);
  assert.equal((await users.Ben.post('/me/invites', { mode: 'event', note: 'mail mich: a@b.de' })).status, 400, 'Kontaktdaten in der Notiz');
  for (let i = 0; i < 3; i += 1) assert.equal((await users.Ben.post('/me/invites', { mode: 'personal' })).status, 201);
  assert.equal((await users.Ben.post('/me/invites', { mode: 'personal' })).status, 429);
  const mine = (await users.Ben.get('/me/invites')).json.items.find((i) => i.active);
  assert.equal((await users.Ben.post(`/me/invites/${mine.token}/redeem`, {})).status, 400, 'nicht der eigene Code');
  assert.equal((await users.Privat.post(`/me/invites/${mine.token}/redeem`, {})).status, 403, 'Scannen nur mit sichtbarem Profil');
  const anon = await fetch(`${base}/me/invites/${mine.token}`);
  assert.equal(anon.status, 401, 'ohne Anmeldung keine Vorschau');
});

test('Blockieren und geblockte Einladende: Code wirkt nicht', async () => {
  const made = await users.Ben.get('/me/invites');
  const token = made.json.items.find((i) => i.active).token;
  await users.Cara.put(`/me/blocks/${ids.Ben.pub}`, {});
  assert.equal((await users.Cara.post(`/me/invites/${token}/redeem`, {})).status, 404);
  await users.Cara.delete(`/me/blocks/${ids.Ben.pub}`);
});

test('Rangliste „Kontakte“: nur Verbundene mit Freigabe und man selbst', async () => {
  const board = (await users.Anna.get('/me/leaderboard?scope=kontakte&period=gesamt')).json;
  const names = board.entries.map((e) => e.displayName).sort();
  assert.deepEqual(names, ['Anna', 'Ben', 'Cara'], 'Anna ist mit Ben und Cara verbunden, Dora nicht');
  const solo = (await users.Dora.get('/me/leaderboard?scope=kontakte&period=gesamt')).json;
  assert.ok(solo.entries.every((e) => ['Dora', 'Cara'].includes(e.displayName)));
  assert.ok(!solo.entries.some((e) => e.displayName === 'Anna'));
});

test('Export enthält Einladungen ohne Code; Konto löschen entfernt alles', async () => {
  const exp = (await users.Cara.get('/auth/me/export')).json;
  assert.ok(Array.isArray(exp.invites) && exp.invites.length >= 1);
  assert.ok(exp.invites.every((i) => !('token' in i)));
  const del = await users.Cara.delete('/auth/me');
  assert.ok([200, 204].includes(del.status));
  for (const t of ['invites', 'connection_notes']) {
    const col = t === 'invites' ? 'inviter_id' : 'user_id';
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?`).get(ids.Cara.uid).n, 0, t);
  }
});
