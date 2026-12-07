// Begrenzungen, Header, URL- und Feldprüfung der öffentlichen Endpunkte
// (Spec 2026-12-07-security-haertung: AC-4 bis AC-7, AC-11).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'on'; // die Begrenzer sind hier ausdrücklich eingeschaltet
process.env.ADMIN_USER = 'admin';
process.env.ADMIN_PASSWORD = 'geheim-und-lang-genug';
delete process.env.CORS_ORIGINS;
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const eventsRepo = require('../src/db/eventsRepo');
const { makeJobInput } = require('./helpers/jobFixture');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

let ipCounter = 0;
const freshIp = () => `203.0.113.${(ipCounter += 1)}`; // "req.ip" kommt über X-Forwarded-For (trust proxy loopback)
const post = (path, body, ip, extra = {}) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...extra },
    body: JSON.stringify(body),
  });

const validEvent = (o = {}) => ({ title: 'Testevent', category: 'Sonstiges', start_date: '2027-05-01T18:00', ...o });

test('AC-4: elfte Link-Anfrage je Minute bekommt 429 mit Retry-After, andere Adressen nicht', async () => {
  const ip = freshIp();
  for (let i = 0; i < 10; i++) {
    const r = await post('/events/extract-link', { url: 'http://localhost/' }, ip);
    assert.equal(r.status, 422);
  }
  const blocked = await post('/events/extract-link', { url: 'http://localhost/' }, ip);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  const other = await post('/events/extract-link', { url: 'http://localhost/' }, freshIp());
  assert.equal(other.status, 422);
  // gilt auch für die Stellen-Route (eigener Zähler)
  const jobs = await post('/jobs/extract-link', { url: 'http://localhost/' }, ip);
  assert.equal(jobs.status, 422);
});

test('AC-5: Texterkennung lehnt Nicht-Bilder, zu große Dateien und zu viele Anfragen ab', async () => {
  const send = (bytes, type, ip) => {
    const form = new FormData();
    form.append('image', new Blob([bytes], { type }), 'x.png');
    return fetch(`${base}/events/extract-image`, { method: 'POST', headers: { 'x-forwarded-for': ip }, body: form });
  };
  const ip = freshIp();
  // behauptet image/png, ist aber Text
  const fake = await send(Buffer.from('<html>kein bild</html>'), 'image/png', ip);
  assert.equal(fake.status, 400);
  assert.match((await fake.json()).error, /PNG-, JPEG- und WebP/);
  // über 5 MB
  const big = await send(Buffer.alloc(5 * 1024 * 1024 + 10, 1), 'image/png', ip);
  assert.equal(big.status, 413);
  // 5 pro Minute: drei weitere gehen noch durch (400), dann 429
  for (let i = 0; i < 3; i++) assert.equal((await send(Buffer.from('x'), 'image/png', ip)).status, 400);
  assert.equal((await send(Buffer.from('x'), 'image/png', ip)).status, 429);
});

test('AC-6: überlange Felder, zu viele Tags und ungültige Links geben 400', async () => {
  const ip = freshIp();
  const long = await post('/events', validEvent({ title: 'x'.repeat(201) }), ip);
  assert.equal(long.status, 400);
  assert.match((await long.json()).error, /title ist zu lang/);
  assert.equal((await post('/events', validEvent({ description: 'x'.repeat(5001) }), ip)).status, 400);
  assert.equal((await post('/events', validEvent({ tags: Array(11).fill('a') }), ip)).status, 400);
  assert.equal((await post('/events', validEvent({ tags: ['x'.repeat(41)] }), ip)).status, 400);
  assert.equal((await post('/events', validEvent({ tags: 'a,b' }), ip)).status, 400);
  for (const url of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'https://user:pw@example.com/']) {
    const r = await post('/events', validEvent({ url }), ip);
    assert.equal(r.status, 400, url);
  }
  const ok = await post('/events', validEvent({ url: 'https://example.com/a', tags: ['a', 'b'] }), ip);
  assert.equal(ok.status, 201);
});

test('AC-6: Einreichungen sind auf 10 pro Stunde je Adresse begrenzt', async () => {
  const ip = freshIp();
  for (let i = 0; i < 10; i++) assert.equal((await post('/events', validEvent({ title: `E${i}` }), ip)).status, 201);
  assert.equal((await post('/events', validEvent({ title: 'zu viel' }), ip)).status, 429);
  assert.equal((await post('/events', validEvent({ title: 'andere Adresse' }), freshIp())).status, 201);
});

test('AC-6: Stellen mit überlangen Feldern oder ungültigem Link werden abgelehnt', async () => {
  const ip = freshIp();
  const long = await post('/jobs', makeJobInput({ description: 'x'.repeat(20001) }), ip);
  assert.equal(long.status, 400);
  assert.match((await long.json()).error, /description ist zu lang/);
  assert.equal((await post('/jobs', makeJobInput({ apply_url: 'javascript:alert(1)' }), ip)).status, 400);
  assert.equal((await post('/jobs', makeJobInput(), ip)).status, 201);
});

test('AC-6: bei 200 offenen Einreichungen kommt 503', async () => {
  for (let i = 0; i < 200; i++) {
    eventsRepo.createEvent({ title: `Warteschlange ${i}`, category: 'Sonstiges', start_date: '2027-06-01T10:00', source: 'manual', status: 'pending' });
  }
  const r = await post('/events', validEvent({ title: 'Nr. 201' }), freshIp());
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /später/);
  // Scraper-Events zählen nicht mit
  assert.ok(eventsRepo.countPendingSubmissions() >= 200);
});

test('AC-7: Sicherheits-Header an der API, no-store im Admin, kein CORS ohne Konfiguration', async () => {
  const r = await fetch(`${base}/health`, { headers: { origin: 'https://fremd.example' } });
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(r.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  const admin = await fetch(`${base}/admin/stats`);
  assert.equal(admin.status, 401);
  assert.equal(admin.headers.get('cache-control'), 'no-store');
  assert.equal(admin.headers.get('x-content-type-options'), 'nosniff');
});

test('Allgemeines Auffangnetz: 300 Anfragen je Minute und Adresse', async () => {
  const ip = freshIp();
  let last;
  for (let i = 0; i < 301; i++) last = await fetch(`${base}/health`, { headers: { 'x-forwarded-for': ip } });
  assert.equal(last.status, 429);
  assert.equal((await fetch(`${base}/health`, { headers: { 'x-forwarded-for': freshIp() } })).status, 200);
});
