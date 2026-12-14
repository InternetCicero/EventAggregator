// Zusage, "war dabei", XP, Statistik, Mandantentrennung, Export und Löschung (Spec 2026-12-14-teilnahme-xp).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { adminHeaders, registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');

let server;
let base;
let a;
let b;
const ids = {};
const day = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date(Date.now() + offset * 86_400_000));
function addEvent(key, { offset = 0, status = 'approved', category = 'Networking' } = {}) {
  const info = db.prepare('INSERT INTO events (title, category, start_date, status) VALUES (?, ?, ?, ?)').run(`Event ${key}`, category, `${day(offset)}T18:00`, status);
  ids[key] = Number(info.lastInsertRowid);
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const code = accessCodes.createCode({ label: 'Test', maxUses: 50 });
  a = await registerAndLogin(base, 'a@example.org', code.code);
  b = await registerAndLogin(base, 'b@example.org', code.code);
  addEvent('heute');
  addEvent('gestern', { offset: -1, category: 'Karriere' });
  addEvent('zukunft', { offset: 5 });
  addEvent('alt', { offset: -90 });
  addEvent('offen', { status: 'pending' });
  for (let i = 1; i <= 4; i++) addEvent(`t${i}`, { offset: 0 });
});
after(() => server.close());

const put = (c, key, body) => c.put(`/me/attendance/${ids[key] ?? key}`, body);

test('ohne Anmeldung 401', async () => {
  const { Client } = require('./helpers/authHarness');
  assert.equal((await new Client(base).get('/me/stats')).status, 401);
});

test('Zusage bringt keine XP, "war dabei" 10, Nachweis +5, doppelt nichts', async () => {
  const going = await put(a, 'heute', { status: 'going' });
  assert.equal(going.status, 200);
  assert.equal(going.json.awarded, 0);
  assert.equal(going.json.stats.xp, 0);
  const done = await put(a, 'heute', { status: 'attended' });
  assert.equal(done.json.awarded, 10);
  const again = await put(a, 'heute', { status: 'attended' });
  assert.equal(again.json.awarded, 0);
  const proof = await put(a, 'heute', { status: 'attended', proof: 'Zusage per Mail vom Veranstalter' });
  assert.equal(proof.json.awarded, 5);
  assert.equal(proof.json.stats.xp, 15);
  assert.equal(proof.json.stats.level, 1);
  const list = await a.get('/me/attendance');
  assert.equal(list.json.items[0].proof, 'Zusage per Mail vom Veranstalter');
  assert.equal((await put(a, 'heute', { status: 'going' })).status, 409, 'kein Zurück von "war dabei" zu Zusage');
});

test('Regeln: Zukunft, zu alt, nicht freigegeben, unbekannt, Status', async () => {
  assert.equal((await put(a, 'zukunft', { status: 'attended' })).status, 400);
  assert.equal((await put(a, 'zukunft', { status: 'going' })).status, 200);
  assert.equal((await put(a, 'alt', { status: 'attended' })).status, 400);
  assert.equal((await put(a, 'offen', { status: 'going' })).status, 404);
  assert.equal((await put(a, 99999, { status: 'going' })).status, 404);
  assert.equal((await put(a, 'abc', { status: 'going' })).status, 404);
  assert.equal((await put(a, 'gestern', { status: 'xp' })).status, 400);
  assert.equal((await put(a, 'gestern', { status: 'going', proof: 'x' })).status, 400, 'Nachweis nur bei war dabei');
});

test('Nachweis: Kontaktdaten und Links abgelehnt, lange Texte gekürzt', async () => {
  for (const bad of ['mail an max@example.org', 'siehe https://x.de/t', 'www.ticket.example', 'Tel +49 170 1234567', 'ticket.de/abc']) {
    assert.equal((await put(b, 'gestern', { status: 'attended', proof: bad })).status, 400, bad);
  }
  const ok = await put(b, 'gestern', { status: 'attended', proof: 'x'.repeat(300) });
  assert.equal(ok.status, 200);
  assert.equal((await b.get('/me/attendance')).json.items[0].proof.length, 120);
});

test('höchstens 3 Teilnahmen je Tag', async () => {
  assert.equal((await put(a, 't1', { status: 'attended' })).status, 200); // a hat schon "heute" -> 2 von 3
  assert.equal((await put(a, 't2', { status: 'attended' })).status, 200);
  const third = await put(a, 't3', { status: 'attended' });
  assert.equal(third.status, 429);
  assert.equal((await put(a, 't3', { status: 'going' })).status, 200, 'Zusage bleibt möglich');
});

test('Nachweis liegt verschlüsselt in der Datenbank', () => {
  const rows = db.prepare('SELECT proof_enc FROM attendances WHERE proof_enc IS NOT NULL').all();
  assert.ok(rows.length >= 2);
  for (const r of rows) assert.doesNotMatch(r.proof_enc, /Zusage|xxxx/);
});

test('Statistik: Themen, Monate, Level; Mandantentrennung', async () => {
  const s = (await a.get('/me/stats')).json;
  assert.equal(s.attended, 3);
  assert.ok(s.byCategory.some((c) => c.category === 'Networking'));
  assert.equal(s.xp, 15 + 10 + 10);
  assert.equal(s.level, 2);
  const sb = (await b.get('/me/stats')).json;
  assert.equal(sb.attended, 1);
  assert.equal(sb.xp, 15);
  assert.ok(!(await b.get('/me/attendance')).json.items.some((i) => i.eventId === ids.heute), 'b sieht nichts von a');
  assert.equal((await b.delete(`/me/attendance/${ids.heute}`)).status, 204);
  assert.equal((await a.get('/me/stats')).json.attended, 3, 'Löschen bei b ändert a nicht');
});

test('Entfernen und erneutes Eintragen vervielfacht die XP nicht', async () => {
  const before = (await a.get('/me/stats')).json.xp;
  assert.equal((await a.delete(`/me/attendance/${ids.t2}`)).status, 204);
  assert.equal((await a.get('/me/stats')).json.xp, before, 'XP bleiben');
  const again = await a.put(`/me/attendance/${ids.t2}`, { status: 'attended' });
  assert.equal(again.status, 200);
  assert.equal((await a.get('/me/stats')).json.xp, before, 'kein zweites Mal');
});

test('CSRF: fremder Ursprung wird abgewiesen', async () => {
  const r = await a.put(`/me/attendance/${ids.t4}`, { status: 'going' }, { headers: { origin: 'https://evil.example' } });
  assert.equal(r.status, 403);
});

test('Export enthält Teilnahmen und XP; Löschen entfernt alles', async () => {
  const exp = (await a.get('/auth/me/export')).json;
  assert.ok(exp.attendances.length >= 2);
  assert.ok(exp.xp.length >= 2);
  const row = db.prepare('SELECT id FROM users WHERE status = ? ORDER BY id LIMIT 1').get('active');
  assert.equal((await a.delete('/auth/me')).status, 204);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name);
  for (const t of tables) {
    if (!db.prepare(`PRAGMA table_info(${t})`).all().some((c) => c.name === 'user_id')) continue;
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`).get(row.id).n, 0, `${t} ist nach dem Löschen leer`);
  }
});

test('Quelltext der neuen Dateien setzt kein SQL per Verkettung zusammen', () => {
  for (const f of ['attendance/service.js', 'xp/ledger.js', 'routes/me.js']) {
    const src = fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
    assert.doesNotMatch(src, /\.(prepare|exec)\(\s*[`'"][^`'"]*(\+|\$\{(?!marks))/, f);
  }
});

test('Admin-Zugang bleibt getrennt', async () => {
  const { Client } = require('./helpers/authHarness');
  assert.equal((await new Client(base).get('/me/stats', { headers: adminHeaders })).status, 401);
});
