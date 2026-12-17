// Netzwerk Stufe J2: fester Code, Vorschläge, LinkedIn-Link, Rangliste nur für Kontakte, Zähler (Spec 2026-12-15-netzwerk-zielbild).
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
const FLAGS = { showProfile: true, showAttendance: true, showLeaderboard: false };

async function member(name, code, flags = FLAGS) {
  const email = `${name.toLowerCase()}@example.org`;
  const client = await registerAndLogin(base, email, code);
  const r = await client.put('/me/public-profile', profile(name));
  assert.equal(r.status, 200, r.text);
  assert.equal((await client.put('/me/visibility', flags)).status, 200);
  users[name] = client;
  ids[name] = { pub: r.json.profile.publicId, uid: uid(email) };
}
const attend = (name, eventId) =>
  db.prepare("INSERT INTO attendances (user_id, event_id, status, event_title, event_start, created_at) VALUES (?, ?, 'going', 'Event', '2030-01-01', 1)").run(ids[name].uid, eventId);

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const code = accessCodes.createCode({ label: 'G', maxUses: 50 });
  for (const n of ['Anna', 'Ben', 'Cara', 'Dora', 'Emil', 'Fritz']) await member(n, code.code);
  await member('Stumm', code.code, { showProfile: true, showAttendance: false, showLeaderboard: false });
});
after(() => server.close());

test('Fester Code: kein Ablauf, mehrfach nutzbar, nur einer, beendbar', async () => {
  const made = await users.Anna.post('/me/invites', { mode: 'profile', note: 'Visitenkarte' });
  assert.equal(made.status, 201, made.text);
  assert.equal(made.json.mode, 'profile');
  assert.equal(made.json.expiresAt, null);
  assert.equal((await users.Anna.post('/me/invites', { mode: 'profile' })).status, 409, 'nur ein fester Code');
  for (const n of ['Ben', 'Cara', 'Dora']) assert.equal((await users[n].post(`/me/invites/${made.json.token}/redeem`, {})).json.status, 'connected');
  const mine = (await users.Anna.get('/me/invites')).json.items.find((i) => i.id === made.json.id);
  assert.equal(mine.uses, 3);
  assert.equal(mine.active, true);
  // Auch Wochen später noch in der Liste und gültig (kein Ablauf)
  db.prepare('UPDATE invites SET created_at = ? WHERE id = ?').run(Date.now() - 40 * 86_400_000, made.json.id);
  assert.ok((await users.Anna.get('/me/invites')).json.items.some((i) => i.id === made.json.id));
  assert.equal((await users.Emil.get(`/me/invites/${made.json.token}`)).json.mode, 'profile');
  assert.equal((await users.Anna.delete(`/me/invites/${made.json.id}`)).status, 200);
  assert.equal((await users.Emil.post(`/me/invites/${made.json.token}/redeem`, {})).status, 404, 'beendet');
  assert.equal((await users.Anna.post('/me/invites', { mode: 'profile' })).status, 201, 'danach ein neuer');
});

test('Vorschläge: gemeinsame Events (nur mit Freigabe) und Projekte, ohne Verbundene und Blockierte', async () => {
  attend('Ben', 1); attend('Emil', 1); attend('Fritz', 1); attend('Stumm', 1); attend('Cara', 1);
  attend('Ben', 2); attend('Emil', 2);
  const proj = db.prepare("INSERT INTO projects (owner_id, title, description, category, format, max_members, created_at) VALUES (?, 'P', 'd', 'Sonstiges', 'online', 5, 1)").run(ids.Ben.uid).lastInsertRowid;
  for (const n of ['Anna', 'Ben', 'Fritz']) db.prepare("INSERT INTO project_members (project_id, user_id, role, status, created_at) VALUES (?, ?, 'member', 'accepted', 1)").run(proj, ids[n].uid);
  attend('Anna', 1); attend('Anna', 2);
  await users.Anna.put(`/me/blocks/${ids.Cara.pub}`, {});
  const s = (await users.Anna.get('/me/suggestions')).json.items;
  const names = s.map((x) => x.displayName);
  assert.ok(!names.includes('Ben') && !names.includes('Dora'), 'Verbundene erscheinen nicht');
  assert.ok(!names.includes('Cara'), 'Blockierte erscheinen nicht');
  assert.ok(!names.includes('Stumm'), 'ohne Teilnahme-Freigabe kein Vorschlag über Events');
  assert.deepEqual(names, ['Fritz', 'Emil'], 'Reihenfolge nach Gewicht');
  const emil = s.find((x) => x.displayName === 'Emil');
  assert.deepEqual([emil.events, emil.projects], [2, 0]);
  assert.deepEqual(Object.keys(emil).sort(), ['displayName', 'events', 'invited', 'level', 'projects', 'publicId']);
  assert.ok(s.length <= 10);
  const fritz = s.find((x) => x.displayName === 'Fritz');
  assert.deepEqual([fritz.events, fritz.projects], [1, 1]);
  assert.ok(names.indexOf('Fritz') < names.indexOf('Emil'), 'ein Projekt zählt mehr als ein Event');
  await users.Anna.delete(`/me/blocks/${ids.Cara.pub}`);
  // Maßgeblich ist die Freigabe der vorgeschlagenen Person: Stumm sieht Anna (freigegeben), Anna sieht Stumm nicht (oben)
  assert.ok((await users.Stumm.get('/me/suggestions')).json.items.some((x) => x.displayName === 'Anna'));
});

test('LinkedIn-Link: strenge Prüfung, nur für Verbundene und nur mit Freigabe', async () => {
  for (const bad of ['javascript:alert(1)', 'http://www.linkedin.com/in/anna-x', 'https://evil.example/in/anna-x', 'https://www.linkedin.com/in/anna-x?utm=1', 'https://www.linkedin.com/company/x', 'https://linkedin.com.evil.de/in/abc', 'https://www.linkedin.com/in/a b']) {
    assert.equal((await users.Anna.put('/me/linkedin', { url: bad })).status, 400, bad);
  }
  assert.equal((await users.Anna.put('/me/visibility', { ...FLAGS, linkedinVisible: true })).status, 400, 'ohne Adresse nicht freigeben');
  const ok = await users.Anna.put('/me/linkedin', { url: ' https://de.linkedin.com/in/anna-muster/ ' });
  assert.equal(ok.json.linkedinUrl, 'https://www.linkedin.com/in/anna-muster');
  const hidden = (await users.Ben.get(`/me/profiles/${ids.Anna.pub}`)).json;
  assert.equal(hidden.linkedinUrl, null, 'ohne Freigabe nie sichtbar');
  assert.equal((await users.Anna.put('/me/visibility', { ...FLAGS, linkedinVisible: true })).json.linkedinVisible, true);
  assert.equal((await users.Ben.get(`/me/profiles/${ids.Anna.pub}`)).json.linkedinUrl, 'https://www.linkedin.com/in/anna-muster', 'Verbundene sehen ihn');
  assert.equal((await users.Emil.get(`/me/profiles/${ids.Anna.pub}`)).json.linkedinUrl, null, 'Nicht-Verbundene nicht');
  assert.equal((await users.Anna.put('/me/visibility', { ...FLAGS })).json.linkedinVisible, true, 'fehlender Wert behält den Stand');
  await users.Anna.put('/me/visibility', { ...FLAGS, showProfile: false, showAttendance: false });
  assert.equal((await users.Ben.get(`/me/profiles/${ids.Anna.pub}`)).status, 404);
  await users.Anna.put('/me/visibility', FLAGS);
  assert.equal((await users.Anna.put('/me/linkedin', { url: '' })).json.linkedinUrl, null);
  assert.equal((await users.Ben.get(`/me/profiles/${ids.Anna.pub}`)).json.linkedinUrl, null, 'gelöscht, auch die Freigabe');
});

test('Rangliste „nur Kontakte“: sichtbar für Verbundene, nicht in „Alle“, nicht für Fremde', async () => {
  for (const n of ['Anna', 'Ben', 'Emil']) ledger.award(ids[n].uid, 'connection', `j2-${n}`, Date.now());
  await users.Ben.put('/me/visibility', { ...FLAGS, showLeaderboardContacts: true });
  await users.Emil.put('/me/visibility', { ...FLAGS, showLeaderboardContacts: true });
  const v = (await users.Ben.get('/me/visibility')).json;
  assert.equal(v.showLeaderboardContacts, true);
  assert.equal(v.showLeaderboard, false);
  const kontakte = (await users.Anna.get('/me/leaderboard?scope=kontakte&period=gesamt')).json.entries.map((e) => e.displayName);
  assert.ok(kontakte.includes('Ben'), 'Ben ist verbunden und hat Kontakte freigegeben');
  assert.ok(!kontakte.includes('Emil'), 'Emil ist nicht verbunden');
  const alle = (await users.Anna.get('/me/leaderboard?scope=alle&period=gesamt')).json.entries.map((e) => e.displayName);
  assert.ok(!alle.includes('Ben'), 'in „Alle“ nur mit voller Freigabe');
  const emilOwn = (await users.Emil.get('/me/leaderboard?scope=kontakte&period=gesamt')).json;
  assert.ok(emilOwn.me?.rank, 'eigener Rang auch ohne Kontakte');
  await users.Ben.put('/me/visibility', { ...FLAGS, showLeaderboard: true });
  assert.equal((await users.Ben.get('/me/visibility')).json.showLeaderboardContacts, true, 'volle Freigabe schließt Kontakte ein');
  assert.ok((await users.Anna.get('/me/leaderboard?scope=alle&period=gesamt')).json.entries.some((e) => e.displayName === 'Ben'));
  await users.Ben.put('/me/visibility', { ...FLAGS, showLeaderboard: false, showLeaderboardContacts: false });
  assert.ok(!(await users.Anna.get('/me/leaderboard?scope=kontakte&period=gesamt')).json.entries.some((e) => e.displayName === 'Ben'));
});

test('Zähler offener Anfragen steht in /auth/me; Blockierte und Unsichtbare zählen nicht', async () => {
  assert.equal((await users.Dora.get('/auth/me')).json.network.incoming, 0);
  await users.Emil.post(`/me/connections/${ids.Dora.pub}`, {});
  await users.Fritz.post(`/me/connections/${ids.Dora.pub}`, {});
  assert.equal((await users.Dora.get('/auth/me')).json.network.incoming, 2);
  await users.Dora.put(`/me/blocks/${ids.Fritz.pub}`, {});
  assert.equal((await users.Dora.get('/auth/me')).json.network.incoming, 1);
  await users.Dora.post(`/me/connections/${ids.Emil.pub}/accept`, {});
  assert.equal((await users.Dora.get('/auth/me')).json.network.incoming, 0);
  const exp = (await users.Dora.get('/auth/me/export')).json;
  assert.ok(!('network' in exp), 'der Export bleibt unverändert');
});
