// Geschützte Ressourcen (Spec 2026-12-14-geschuetzte-ressourcen)
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
// Eigener Katalog nur für den Test, damit er nicht an den echten Preisen und Inhalten hängt
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'protected-'));
fs.writeFileSync(path.join(fixtureDir, 'testinhalt.md'), '# Checkliste: Bewerbung (Testinhalt)\n');
fs.writeFileSync(path.join(fixtureDir, 'resources.json'), JSON.stringify([{ id: 'test-ressource', title: 'Testressource', description: 'nur für Tests', category: 'Sonstiges', cost: 60, type: 'datei', file: 'testinhalt.md' }]));
process.env.PROTECTED_DIR = fixtureDir;
const { registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const ledger = require('../src/xp/ledger');
const resources = require('../src/resources/service');
const { emailLookup } = require('../src/auth/crypto');

let server;
let base;
let a;
let b;
let aId;
const RID = 'test-ressource';
const COST = resources.find(RID).cost; // Preis kommt aus dem Katalog, Tests hängen nicht an einer festen Zahl

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const code = accessCodes.createCode({ label: 'R', maxUses: 10 });
  a = await registerAndLogin(base, 'ra@example.org', code.code);
  b = await registerAndLogin(base, 'rb@example.org', code.code);
  aId = db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(emailLookup('ra@example.org')).id;
});
after(() => {
  server.close();
  fs.rmSync(fixtureDir, { recursive: true, force: true });
});

test('öffentliche Vorschau zeigt nur Titel und Preis, nie Datei oder Link', async () => {
  const r = await fetch(`${base}/resources`);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.items.length, 1);
  assert.deepEqual(Object.keys(j.items[0]).sort(), ['category', 'cost', 'description', 'id', 'title', 'type']);
  const text = JSON.stringify(j);
  assert.ok(!/testinhalt|\.md|"file"|"url"/.test(text), 'kein Dateiname und keine URL in der Vorschau');
});

test('ohne Anmeldung kein Zugriff; Liste zeigt Kosten, aber keinen Inhalt', async () => {
  assert.equal((await fetch(`${base}/me/resources`)).status, 401);
  assert.equal((await fetch(`${base}/me/resources/${RID}/content`)).status, 401);
  const l = (await a.get('/me/resources')).json;
  assert.equal(l.balance, 0);
  assert.deepEqual(Object.keys(l.items[0]).sort(), ['category', 'cost', 'description', 'id', 'title', 'type', 'unlocked']);
  assert.equal(l.items[0].unlocked, false);
});

test('ohne Freischaltung gibt es keinen Inhalt; zu wenig Punkte: 402, Guthaben bleibt', async () => {
  assert.equal((await a.get(`/me/resources/${RID}/content`)).status, 404);
  assert.equal((await a.post(`/me/resources/${RID}/unlock`, {})).status, 402);
  assert.equal((await a.get('/me/resources')).json.balance, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM unlocks').get().n, 0);
});

test('Freischalten bucht einmal, Inhalt nur für die Käuferin, Level bleibt', async () => {
  ledger.award(aId, 'attend', 'e1');
  ledger.award(aId, 'attend', 'e2');
  ledger.award(aId, 'attend_proof', 'e2');
  ledger.award(aId, 'project_done', 'p1');
  ledger.award(aId, 'project_done', 'p2');
  assert.ok(ledger.total(aId) >= COST, 'genug Punkte für die Checkliste');
  const before = ledger.summary(aId).level;
  const total = ledger.total(aId);
  const ok = await a.post(`/me/resources/${RID}/unlock`, {});
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.json.balance, total - COST);
  assert.equal((await a.post(`/me/resources/${RID}/unlock`, {})).status, 409, 'nicht doppelt');
  assert.equal((await a.get('/me/resources')).json.balance, total - COST);
  assert.equal(ledger.summary(aId).level, before, 'Ausgeben senkt das Level nicht');
  const viaClient = await a.get(`/me/resources/${RID}/content`);
  assert.equal(viaClient.status, 200);
  assert.match(viaClient.text, /Checkliste: Bewerbung/);
  assert.equal((await b.get(`/me/resources/${RID}/content`)).status, 404, 'andere Konten bekommen nichts');
});

test('viele gleichzeitige Freischaltungen buchen höchstens einmal und nie ins Minus', async () => {
  const c = await registerAndLogin(base, 'rc@example.org', accessCodes.createCode({ label: 'R2', maxUses: 3 }).code);
  const cId = db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(emailLookup('rc@example.org')).id;
  for (let i = 0; i < 7; i += 1) ledger.award(cId, 'attend', `x${i}`); // 70 Punkte: reicht für eine Freischaltung, nicht für zwei
  assert.ok(ledger.total(cId) >= COST && ledger.total(cId) < 2 * COST);
  const results = await Promise.all(Array.from({ length: 6 }, () => c.post(`/me/resources/${RID}/unlock`, {})));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM unlocks WHERE user_id = ?').get(cId).n, 1);
  assert.ok(resources.balance(cId) >= 0);
});

test('unbekannte und manipulierte Kennungen führen nirgendwohin', async () => {
  for (const id of ['..', '..%2F..%2Fetc%2Fpasswd', 'nope', 'x'.repeat(200)]) {
    assert.equal((await a.get(`/me/resources/${id}/content`)).status, 404, id);
    assert.equal((await a.post(`/me/resources/${id}/unlock`, {})).status, 404, id);
  }
  assert.equal(resources.find('../resources'), undefined);
});

test('der Ordner protected ist nicht öffentlich erreichbar', async () => {
  for (const p of ['/protected/testinhalt.md', '/protected/resources.json', '/api/protected/testinhalt.md']) {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${p}`);
    assert.notEqual(r.status, 200, p);
  }
});

test('Löschung entfernt Freischaltungen, Export enthält sie, Admin sieht nur Zahlen', async () => {
  const exp = (await a.get('/auth/me/export')).json;
  assert.equal(exp.unlocks[0].resourceId, RID);
  const del = await a.delete('/auth/me');
  assert.ok([200, 204].includes(del.status));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM unlocks WHERE user_id = ?').get(aId).n, 0);
  assert.equal(typeof resources.stats()[0].unlocks, 'number');
});
