// Sicherer Abruf fremder Seiten (Spec 2026-12-07-security-haertung, F1: AC-1 bis AC-3).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { isPublicAddress } = require('../src/net/addressGuard');
const { safeFetchHtml, parseTarget } = require('../src/net/safeFetch');

test('Adresssperre: gesperrte IPv4-Bereiche', () => {
  for (const ip of [
    '0.0.0.0', '0.1.2.3', '10.1.2.3', '100.64.0.1', '100.127.255.255', '127.0.0.1', '127.9.9.9', '169.254.169.254',
    '172.16.0.1', '172.31.9.9', '192.0.0.8', '192.168.0.1', '198.18.0.1', '198.19.255.255', '224.0.0.1', '239.1.1.1',
    '240.0.0.1', '255.255.255.255', '192.0.2.5', '198.51.100.7', '203.0.113.9',
  ]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
});

test('Adresssperre: öffentliche IPv4 bleiben erlaubt (auch knapp neben gesperrten Bereichen)', () => {
  for (const ip of ['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.15.255.255', '172.32.0.1', '100.63.255.255', '100.128.0.1', '198.17.255.255', '198.20.0.1', '223.255.255.255']) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
});

test('Adresssperre: IPv6 und in IPv6 verpackte IPv4', () => {
  for (const ip of [
    '::', '::1', 'fe80::1', 'fc00::1', 'fd12:3456::1', 'ff02::1', '2001:db8::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '::ffff:a00:1', '::ffff:169.254.169.254',
    '64:ff9b::7f00:1', '64:ff9b::a9fe:a9fe', '2002:7f00:1::1', '::127.0.0.1', '0:0:0:0:0:ffff:7f00:1',
  ]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of ['2a00:1450:4001::1', '2606:4700:4700::1111', '::ffff:8.8.8.8', '64:ff9b::808:808']) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
});

test('Adresssperre: Unsinn gilt als gesperrt', () => {
  for (const v of ['', 'foo', '1.2.3', '1.2.3.4.5', null, undefined, '::g']) assert.equal(isPublicAddress(v), false, String(v));
});

test('parseTarget: Schema, Zugangsdaten, Port, lokale und IP-Adressen', () => {
  assert.throws(() => parseTarget('nope'), /Ungültige URL/);
  assert.throws(() => parseTarget('file:///etc/passwd'), /Nur http\/https/);
  assert.throws(() => parseTarget('http://user:pw@example.com/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://example.com:8080/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://example.com:22/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://localhost/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://foo.localhost/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://127.0.0.1/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://2130706433/'), /nicht erlaubt/); // Dezimalform von 127.0.0.1
  assert.throws(() => parseTarget('http://0x7f.1/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://[::1]/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://[::ffff:127.0.0.1]/'), /nicht erlaubt/);
  assert.throws(() => parseTarget('http://169.254.169.254/latest/meta-data/'), /nicht erlaubt/);
  assert.equal(parseTarget('https://example.com:443/x').hostname, 'example.com');
  assert.equal(parseTarget('http://8.8.8.8/').hostname, '8.8.8.8');
});

// --- Abruf gegen lokale Test-Server; Auflösung und Adressprüfung sind eingeschleust ---
let server;
let port;
const hits = [];
before(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url);
    if (req.url === '/ok') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<title>Hallo</title>');
    if (req.url === '/to-ok') return res.writeHead(302, { location: '/ok' }).end();
    if (req.url === '/to-internal') return res.writeHead(302, { location: 'http://internal.test:' + port + '/ok' }).end();
    if (req.url === '/loop') return res.writeHead(302, { location: '/loop' }).end();
    if (req.url === '/json') return res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    if (req.url === '/huge') {
      res.writeHead(200, { 'content-type': 'text/html' });
      const chunk = 'x'.repeat(64 * 1024);
      const timer = setInterval(() => res.write(chunk), 1);
      res.on('close', () => clearInterval(timer));
      return;
    }
    if (req.url === '/slow') return void setTimeout(() => res.writeHead(200, { 'content-type': 'text/html' }).end('spät'), 3000).unref();
    if (req.url === '/404') return res.writeHead(404).end('weg');
    res.writeHead(404).end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
});
after(() => server.close());

// "public.test" -> 127.0.0.1 (im Test als öffentlich behandelt), "internal.test" -> 10.0.0.1 (gesperrt)
const names = { 'public.test': '127.0.0.1', 'internal.test': '10.0.0.1', 'rebind.test': null };
let rebindCalls = 0;
function options(extra = {}) {
  return {
    allowedPorts: [String(port)],
    isPublic: (a) => a === '127.0.0.1',
    resolve: (host, o, cb) => {
      if (host === 'rebind.test') {
        rebindCalls++;
        return cb(null, [{ address: rebindCalls === 1 ? '127.0.0.1' : '10.0.0.1', family: 4 }]);
      }
      cb(null, [{ address: names[host], family: 4 }]);
    },
    ...extra,
  };
}

test('Abruf: normale Seite und Weiterleitung innerhalb erlaubter Ziele', async () => {
  const r = await safeFetchHtml(`http://public.test:${port}/ok`, options());
  assert.match(r.html, /Hallo/);
  const r2 = await safeFetchHtml(`http://public.test:${port}/to-ok`, options());
  assert.match(r2.html, /Hallo/);
  assert.equal(r2.parsed.pathname, '/ok');
});

test('AC-1: Weiterleitung auf ein internes Ziel wird abgelehnt, ohne dorthin zu verbinden', async () => {
  hits.length = 0;
  await assert.rejects(() => safeFetchHtml(`http://public.test:${port}/to-internal`, options()), /Diese Adresse ist nicht erlaubt/);
  assert.deepEqual(hits, ['/to-internal']);
});

test('AC-1: Name, der direkt auf eine interne Adresse zeigt, wird abgelehnt', async () => {
  await assert.rejects(() => safeFetchHtml(`http://internal.test:${port}/ok`, options()), /Diese Adresse ist nicht erlaubt/);
});

test('AC-2: Namensauflösung wird beim Verbinden geprüft (Rebinding)', async () => {
  // Zweite Auflösung liefert eine interne Adresse: es darf nie dorthin verbunden werden.
  // Weil Prüfung und Verbindung dieselbe Auflösung nutzen, gibt es keine zweite.
  rebindCalls = 0;
  const r = await safeFetchHtml(`http://rebind.test:${port}/ok`, options());
  assert.match(r.html, /Hallo/);
  assert.equal(rebindCalls, 1);
});

test('AC-3: Weiterleitungsschleife, falscher Typ, Größe, Zeit, Statuscode', async () => {
  await assert.rejects(() => safeFetchHtml(`http://public.test:${port}/loop`, options()), /Zu viele Weiterleitungen/);
  await assert.rejects(() => safeFetchHtml(`http://public.test:${port}/json`, options()), /keine Webseite/);
  await assert.rejects(() => safeFetchHtml(`http://public.test:${port}/huge`, options({ maxBytes: 256 * 1024 })), /zu groß/);
  await assert.rejects(() => safeFetchHtml(`http://public.test:${port}/slow`, options({ timeoutMs: 200 })), /zu langsam/);
  await assert.rejects(() => safeFetchHtml(`http://public.test:${port}/404`, options()), /HTTP 404/);
});

test('Namen, die nicht auflösen, geben eine allgemeine Meldung', async () => {
  await assert.rejects(
    () => safeFetchHtml(`http://nix.test:${port}/`, options({ resolve: (h, o, cb) => cb(Object.assign(new Error('x'), { code: 'ENOTFOUND' })) })),
    /Seite konnte nicht abgerufen werden/,
  );
});
