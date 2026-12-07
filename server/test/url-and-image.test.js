// URL- und Bildprüfung (Spec 2026-12-07-security-haertung, F5 und F2: AC-5, AC-11).
process.env.EVENTS_DB_PATH = ':memory:';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeHttpUrl } = require('../src/lib/url');
const { inspectImage } = require('../src/net/imageGuard');
const { resolveUrl } = require('../src/scraper/runSource');
const companies = require('../src/db/companiesRepo');
const { createConcurrencyGate, createLimiter } = require('../src/middleware/rateLimit');

test('AC-11: nur http(s) ohne Zugangsdaten und bis 2000 Zeichen', () => {
  assert.equal(normalizeHttpUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(normalizeHttpUrl('  http://example.com  '), 'http://example.com/');
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'ftp://example.com', 'mailto:a@b.de', 'vbscript:x', '//example.com', 'example.com', '', null, undefined, 'https://u:p@example.com/', 'https://example.com/' + 'a'.repeat(2000)]) {
    assert.equal(normalizeHttpUrl(bad), null, String(bad));
  }
  assert.equal(normalizeHttpUrl('/pfad', 'https://example.com/x/'), 'https://example.com/pfad');
  assert.equal(normalizeHttpUrl('javascript:alert(1)', 'https://example.com/'), null);
});

test('AC-11: Scraper-Links verwerfen fremde Schemata, relative werden aufgelöst', () => {
  assert.equal(resolveUrl('https://example.com/liste/', '/event/1'), 'https://example.com/event/1');
  assert.equal(resolveUrl('https://example.com/', 'javascript:void(0)'), null);
  assert.equal(resolveUrl('https://example.com/', 'data:text/html,x'), null);
  assert.equal(resolveUrl('https://example.com/', null), null);
});

test('AC-11: Firmenwebsite muss http(s) sein', () => {
  assert.equal(companies.normalize({ name: 'A', website: 'javascript:alert(1)' }).errors.length, 1);
  assert.equal(companies.normalize({ name: 'A', website: 'https://a.example' }).errors.length, 0);
  assert.equal(companies.normalize({ name: 'A', website: '' }).errors.length, 0);
});

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function png(w, h) {
  const b = Buffer.alloc(33);
  PNG_SIG.copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
function jpeg(w, h) {
  const b = Buffer.alloc(30);
  b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xe0; b.writeUInt16BE(16, 4); // APP0
  b[20] = 0xff; b[21] = 0xc0; b.writeUInt16BE(11, 22); b[24] = 8; b.writeUInt16BE(h, 25); b.writeUInt16BE(w, 27);
  return b;
}
function webp(w, h) {
  const b = Buffer.alloc(30);
  b.write('RIFF', 0, 'ascii'); b.write('WEBP', 8, 'ascii'); b.write('VP8X', 12, 'ascii');
  b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3);
  return b;
}

test('AC-5: Bildtyp und Größe kommen aus dem Dateikopf', () => {
  assert.deepEqual(inspectImage(png(800, 600)), { type: 'png', width: 800, height: 600 });
  assert.deepEqual(inspectImage(jpeg(1200, 900)), { type: 'jpeg', width: 1200, height: 900 });
  assert.deepEqual(inspectImage(webp(640, 480)), { type: 'webp', width: 640, height: 480 });
  assert.throws(() => inspectImage(png(6000, 5000)), /Megapixel/); // 30 MP
  assert.throws(() => inspectImage(jpeg(5001, 5000)), /Megapixel/);
  assert.equal(inspectImage(png(5000, 5000)).width, 5000); // genau 25 MP ist erlaubt
  for (const bad of [Buffer.from('<html>'), Buffer.from('GIF89a......'), Buffer.alloc(0), Buffer.from('%PDF-1.4 ...........'), png(0, 10)]) {
    assert.throws(() => inspectImage(bad), /PNG-, JPEG- und WebP/);
  }
  assert.throws(() => inspectImage(Buffer.alloc(5 * 1024 * 1024 + 1)), /zu groß/);
});

test('AC-5: höchstens n gleichzeitige Läufe, Freigabe nur einmal wirksam', () => {
  const gate = createConcurrencyGate(2);
  const a = gate.acquire();
  const b = gate.acquire();
  assert.equal(gate.acquire(), null);
  a();
  a(); // doppelt freigegeben zählt einmal
  assert.equal(gate.running, 1);
  assert.ok(gate.acquire());
  b();
});

test('Begrenzer: Fenster läuft ab, Schlüssel sind getrennt', () => {
  process.env.RATE_LIMIT = 'on';
  const limiter = createLimiter({ windowMs: 50, max: 2 });
  const run = (ip) => {
    let status = 200;
    const res = { set() {}, status(s) { status = s; return this; }, json() {} };
    limiter({ ip }, res, () => {});
    return status;
  };
  assert.deepEqual([run('a'), run('a'), run('a'), run('b')], [200, 200, 429, 200]);
  return new Promise((resolve) =>
    setTimeout(() => {
      assert.equal(run('a'), 200);
      resolve();
    }, 80),
  );
});
