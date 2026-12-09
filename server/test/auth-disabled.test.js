// Ohne AUTH_ENABLED gibt es keine Konten-Routen (Spec 2026-12-08-konten: AC-10, AC-20).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.ADMIN_USER = 'admin';
process.env.ADMIN_PASSWORD = 'geheim-und-lang-genug';
delete process.env.AUTH_ENABLED;
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

test('Konten-Routen sind nicht erreichbar, Bestehendes läuft', async () => {
  for (const [method, p] of [['GET', '/auth/me'], ['POST', '/auth/register'], ['GET', '/me/data/saved'], ['GET', '/admin/access/codes']]) {
    const res = await fetch(`${base}${p}`, { method, headers: { 'content-type': 'application/json', Authorization: `Basic ${Buffer.from('admin:geheim-und-lang-genug').toString('base64')}` }, body: method === 'POST' ? '{}' : undefined });
    assert.equal(res.status, 404, p);
  }
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await fetch(`${base}/events`)).status, 200);
});
