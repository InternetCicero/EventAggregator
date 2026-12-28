const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { createClient } = require('../src/client');
const { createServer } = require('../src/index');
const { tools } = require('../src/tools');

function fakeHub(handler) {
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization });
    handler(req, res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, seen, url: `http://127.0.0.1:${server.address().port}` })));
}
const json = (res, body, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

test('Client verweigert http außerhalb von localhost und fehlende Zugangsdaten', () => {
  assert.throws(() => createClient({ baseUrl: 'http://example.org', user: 'a', password: 'b' }), /https/);
  assert.throws(() => createClient({ baseUrl: 'https://example.org', user: '', password: '' }), /ADMIN_USER/);
  assert.throws(() => createClient({ baseUrl: '', user: 'a', password: 'b' }), /STUDENT_HUB_URL/);
});

test('Client sendet nur GET mit Basic-Auth und erlaubt nur Admin-Pfade', async () => {
  const hub = await fakeHub((req, res) => json(res, { ok: true }));
  try {
    const c = createClient({ baseUrl: hub.url, user: 'boss', password: 'geheim' });
    await c.get('/api/admin/stats', { from: '2026-01-01' });
    assert.equal(hub.seen[0].method, 'GET');
    assert.equal(hub.seen[0].auth, 'Basic ' + Buffer.from('boss:geheim').toString('base64'));
    assert.match(hub.seen[0].url, /from=2026-01-01/);
    await assert.rejects(c.get('/api/me/export'), /Pfad nicht erlaubt/);
    await assert.rejects(c.get('/api/admin/../auth/me'), /Pfad nicht erlaubt/);
    await assert.rejects(c.get('/api/admin/%2e%2e/auth/me'), /Pfad nicht erlaubt/);
    await assert.rejects(c.get('/api/admin//x'), /Pfad nicht erlaubt/);
    assert.equal(hub.seen.length, 1);
  } finally {
    hub.server.close();
  }
});

test('Fehlerstatus werden ohne Zugangsdaten gemeldet', async () => {
  const hub = await fakeHub((req, res) => json(res, { error: 'x' }, 401));
  try {
    const c = createClient({ baseUrl: hub.url, user: 'boss', password: 'geheim' });
    await assert.rejects(c.get('/api/admin/stats'), (e) => /401/.test(e.message) && !/geheim/.test(e.message));
  } finally {
    hub.server.close();
  }
});

test('Alle Werkzeuge sind nur lesend und Listen werden gekürzt', async () => {
  const hub = await fakeHub((req, res) => {
    if (req.url.startsWith('/api/admin/events')) return json(res, Array.from({ length: 80 }, (_, i) => ({ id: i, title: `E${i}`, start_date: '2026-01-01', category: 'Karriere', location: 'Köln', status: 'pending', source: 'manual', description: 'lang'.repeat(100) })));
    json(res, []);
  });
  try {
    const client = createClient({ baseUrl: hub.url, user: 'a', password: 'b' });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const mcp = new Client({ name: 't', version: '1' });
    await Promise.all([createServer(client).connect(st), mcp.connect(ct)]);

    const list = await mcp.listTools();
    assert.equal(list.tools.length, tools.length);
    assert.ok(list.tools.every((t) => t.annotations && t.annotations.readOnlyHint === true));

    const r = await mcp.callTool({ name: 'events', arguments: { limit: 5 } });
    const data = JSON.parse(r.content[0].text);
    assert.equal(data.gesamt, 80);
    assert.equal(data.items.length, 5);
    assert.equal(data.items[0].description, undefined);

    for (const t of tools) await mcp.callTool({ name: t.name, arguments: {} });
    assert.ok(hub.seen.every((s) => s.method === 'GET'));
  } finally {
    hub.server.close();
  }
});

test('Serverfehler kommen als Werkzeugfehler zurück statt als Absturz', async () => {
  const hub = await fakeHub((req, res) => json(res, { error: 'kaputt' }, 500));
  try {
    const client = createClient({ baseUrl: hub.url, user: 'a', password: 'b' });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const mcp = new Client({ name: 't', version: '1' });
    await Promise.all([createServer(client).connect(st), mcp.connect(ct)]);
    const r = await mcp.callTool({ name: 'status', arguments: {} });
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /500/);
  } finally {
    hub.server.close();
  }
});
