// Kontodaten verschlüsselt, Migration alter Klartext-Zeilen, Profil-v2-Grenzen
// (Spec 2026-12-11-profil-v2, Abschnitt 9, AC-9).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { Client, registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const store = require('../src/auth/userData');
const { emailLookup } = require('../src/auth/crypto');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const idOf = (email) => db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(emailLookup(email)).id;
const rawOf = (id, kind) => db.prepare('SELECT json FROM user_data WHERE user_id = ? AND kind = ?').get(id, kind).json;
const login = (email) => registerAndLogin(base, email, accessCodes.createCode({ label: 'Krypto' }).code);

test('Profil und Merkliste liegen verschlüsselt in der Datenbank und kommen unverändert zurück', async () => {
  const c = await login('krypto.a@example.org');
  const profile = { version: 2, keywords: ['Geheimwort Strategie'], skills: [{ name: 'Python', level: 2 }] };
  const saved = { version: 1, items: [{ id: 1, title: 'Merkliste Geheimtitel' }] };
  assert.equal((await c.put('/me/data/profile', { data: profile })).status, 200);
  assert.equal((await c.put('/me/data/saved', { data: saved })).status, 200);
  const id = idOf('krypto.a@example.org');
  for (const kind of ['profile', 'saved']) {
    const raw = rawOf(id, kind);
    assert.ok(raw.startsWith(store.PREFIX), kind);
    assert.ok(!raw.includes('Geheim'), `${kind} im Klartext`);
  }
  assert.deepEqual((await c.get('/me/data/profile')).json.data, profile);
  assert.deepEqual((await c.get('/me/data/saved')).json.data, saved);
  assert.deepEqual((await c.get('/auth/me/export')).json.data.profile.data, profile);
});

test('Ein verschlüsselter Wert gilt nur für sein Konto und seine Datenart', async () => {
  const a = await login('krypto.b@example.org');
  const b = await login('krypto.c@example.org');
  await a.put('/me/data/profile', { data: { version: 1, keywords: ['A'] } });
  await b.put('/me/data/profile', { data: { version: 1, keywords: ['B'] } });
  const idA = idOf('krypto.b@example.org');
  const idB = idOf('krypto.c@example.org');
  // Zeile von A in Bs Konto kopieren: darf nicht als Bs Profil lesbar sein
  db.prepare("UPDATE user_data SET json = ? WHERE user_id = ? AND kind = 'profile'").run(rawOf(idA, 'profile'), idB);
  assert.throws(() => store.get(idB, 'profile'));
  db.prepare("INSERT OR REPLACE INTO user_data (user_id, kind, json, updated_at) VALUES (?, 'saved', ?, 1)").run(idA, rawOf(idA, 'profile'));
  assert.throws(() => store.get(idA, 'saved'));
});

test('Migration verschlüsselt alte Klartext-Zeilen genau einmal', async () => {
  await login('krypto.d@example.org');
  const id = idOf('krypto.d@example.org');
  const old = { version: 1, keywords: ['Altbestand'] };
  db.prepare("INSERT OR REPLACE INTO user_data (user_id, kind, json, updated_at) VALUES (?, 'profile', ?, 5)").run(id, JSON.stringify(old));
  assert.throws(() => store.get(id, 'profile'), /nicht verschlüsselt/);
  assert.ok(store.encryptLegacyRows() >= 1);
  assert.ok(rawOf(id, 'profile').startsWith(store.PREFIX));
  assert.deepEqual(store.get(id, 'profile'), { data: old, updatedAt: 5 });
  assert.equal(store.encryptLegacyRows(), 0);
});

test('Profil: Version und Listengrenzen werden geprüft', async () => {
  const c = await login('krypto.e@example.org');
  const put = (data) => c.put('/me/data/profile', { data }).then((r) => r.status);
  assert.equal(await put({ keywords: [] }), 400, 'ohne Version');
  assert.equal(await put({ version: 3 }), 400, 'unbekannte Version');
  assert.equal(await put({ version: 2, goals: [{}, {}, {}, {}] }), 400, 'zu viele Ziele');
  assert.equal(await put({ version: 2, skills: 'Python' }), 400, 'keine Liste');
  assert.equal(await put({ version: 2, skills: Array.from({ length: 31 }, (_, i) => ({ name: `s${i}`, level: 1 })) }), 400);
  assert.equal(await put({ version: 2, goals: [{ kind: 'praktikum' }], skills: [{ name: 'SQL', level: 3 }] }), 200);
  assert.equal((await new Client(base).put('/me/data/profile', { data: { version: 2 } })).status, 401);
});

test('Profil: Schritte je Ziel werden streng geprüft (Spec 2026-12-14-ziele-level, AC-8)', async () => {
  const c = await login('krypto.f@example.org');
  const put = (goals) => c.put('/me/data/profile', { data: { version: 2, goals } }).then((r) => r.status);
  const ok = { text: 'Fallstudien üben', done: false };
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [ok, { text: 'x', done: true }] }]), 200);
  assert.equal(await put([{ kind: 'Praktikum finden' }]), 200, 'alte Form ohne steps');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: Array.from({ length: 9 }, () => ok) }]), 400, 'mehr als 8');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: 'x' }]), 400, 'keine Liste');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [{ text: '', done: false }] }]), 400, 'leerer Text');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [{ text: 'a'.repeat(101), done: false }] }]), 400, 'zu lang');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [{ text: '😀'.repeat(100), done: false }] }]), 200, '100 Zeichen mit Emoji');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [{ text: '😀'.repeat(101), done: false }] }]), 400, '101 Zeichen mit Emoji');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [{ text: 'x', done: 'ja' }] }]), 400, 'done kein Wahrheitswert');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [{ text: 5, done: true }] }]), 400, 'text kein String');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [null] }]), 400, 'null');
  assert.equal(await put([{ kind: 'Praktikum finden', steps: [{ text: 'x', done: true, extra: 1 }] }]), 400, 'Zusatzschlüssel');
  assert.equal(await put(['x']), 400, 'Ziel ist kein Objekt');
  // Rundlauf: gespeichert und unverändert zurück
  await put([{ kind: 'Praktikum finden', steps: [ok] }]);
  const back = await c.get('/me/data/profile');
  assert.deepEqual(back.json.data.goals[0].steps, [ok]);
});

test('Kaputte Altzeile: Start bricht nicht ab, Zeile wird gelöscht statt im Klartext zu bleiben', async () => {
  const c = await login('krypto.f@example.org');
  const id = idOf('krypto.f@example.org');
  await c.put('/me/data/saved', { data: { version: 1, items: [{ id: 7 }] } });
  db.prepare("INSERT OR REPLACE INTO user_data (user_id, kind, json, updated_at) VALUES (?, 'profile', '{kaputt', 9)").run(id);
  assert.doesNotThrow(() => store.encryptLegacyRows());
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM user_data WHERE json LIKE '%kaputt%'").get().n, 0);
  assert.equal((await c.get('/me/data/profile')).json.data, null);
  assert.deepEqual((await c.get('/me/data/saved')).json.data, { version: 1, items: [{ id: 7 }] });
});

test('Nicht entschlüsselbare Zeile: Laden gibt 500 ohne Details, Export der übrigen Daten bleibt möglich', async () => {
  const c = await login('krypto.g@example.org');
  const id = idOf('krypto.g@example.org');
  await c.put('/me/data/saved', { data: { version: 1, items: [{ id: 8 }] } });
  db.prepare("INSERT OR REPLACE INTO user_data (user_id, kind, json, updated_at) VALUES (?, 'profile', ?, 9)").run(id, `${store.PREFIX}AAAAkaputt`);
  const r = await c.get('/me/data/profile');
  assert.equal(r.status, 500);
  assert.doesNotMatch(r.text, /kaputt|verschlüsselt|Ungültig|at |node_modules/);
  const exp = await c.get('/auth/me/export');
  assert.equal(exp.status, 200);
  assert.equal(exp.json.data.profile.error, 'nicht lesbar');
  assert.deepEqual(exp.json.data.saved.data, { version: 1, items: [{ id: 8 }] });
});
