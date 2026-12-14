// Verschlüsselung, Hashes, Zugangscodes, Adressprüfung (Spec 2026-12-08-konten: B1, B17, AC-14, AC-16).
process.env.EVENTS_DB_PATH = ':memory:';
require('./helpers/authHarness');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const c = require('../src/auth/crypto');
const accessCodes = require('../src/auth/accessCodes');
const db = require('../src/db/index');

test('Feldverschlüsselung: Rundreise, neue Nonce, Manipulation und falscher Schlüssel scheitern', () => {
  const a = c.encryptField('anna@example.org', 'email');
  const b = c.encryptField('anna@example.org', 'email');
  assert.notEqual(a, b);
  assert.ok(!Buffer.from(a, 'base64').toString('latin1').includes('anna'));
  assert.equal(c.decryptField(a, 'email'), 'anna@example.org');
  assert.throws(() => c.decryptField(a, 'anderes-feld'));
  const tampered = Buffer.from(a, 'base64');
  tampered[tampered.length - 1] ^= 1;
  assert.throws(() => c.decryptField(tampered.toString('base64'), 'email'));
  const old = process.env.DATA_KEY;
  process.env.DATA_KEY = Buffer.alloc(32, 9).toString('base64');
  try {
    assert.throws(() => c.decryptField(a, 'email'));
  } finally {
    process.env.DATA_KEY = old;
  }
  process.env.DATA_KEY = 'zu-kurz';
  try {
    assert.throws(() => c.encryptField('x'), /DATA_KEY/);
  } finally {
    process.env.DATA_KEY = old;
  }
});

test('Hashes: je Zweck verschieden, stabil, Suchwert unabhängig von der Schreibweise nach Normalisierung', () => {
  assert.equal(c.hashToken('session', 'abc'), c.hashToken('session', 'abc'));
  assert.notEqual(c.hashToken('session', 'abc'), c.hashToken('challenge', 'abc'));
  assert.equal(c.emailLookup(c.normalizeEmail('  Anna@Example.ORG ')), c.emailLookup('anna@example.org'));
  assert.ok(c.safeEqualHex(c.hashToken('code', 'x'), c.hashToken('code', 'x')));
  assert.ok(!c.safeEqualHex(c.hashToken('code', 'x'), c.hashToken('code', 'y')));
  assert.ok(!c.safeEqualHex('', ''));
});

test('AC-16: E-Mail-Prüfung lehnt Tricks ab', () => {
  for (const bad of ["a@b", 'a b@example.org', 'a@example.org\nBcc: x@y.de', '"x"@example.org', 'a@@example.org', '.a@example.org', 'a..b@example.org', 'a@exämple.org', "x'; DROP TABLE users;--", 'a@example.org,b@example.org', 'a@example.org>', `${'a'.repeat(65)}@example.org`, '', null, 12, {}]) {
    assert.equal(c.normalizeEmail(bad), null, String(bad));
  }
  assert.equal(c.normalizeEmail("o'brien+test@Uni-Wien.AT"), "o'brien+test@uni-wien.at");
});

test('Zugangscode: 60 Bit, Anzeige in Gruppen, tolerante Eingabe, nur der Hash liegt in der Datenbank', () => {
  const made = accessCodes.createCode({ label: 'Uni X', maxUses: 2 });
  assert.match(made.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.ok(accessCodes.findUsable(made.code.toLowerCase().replaceAll('-', ' ')));
  assert.equal(accessCodes.findUsable('AAAA-AAAA-AAAA'), null);
  assert.equal(accessCodes.findUsable("' OR 1=1 --"), null);
  const dump = JSON.stringify(db.prepare('SELECT * FROM access_codes').all());
  assert.ok(!dump.includes(made.code.replaceAll('-', '')));
  assert.ok(accessCodes.list().every((r) => !('code_hash' in r)));
  const codes = new Set(Array.from({ length: 500 }, () => accessCodes.createCode({ label: 'x' }).code));
  assert.equal(codes.size, 500);
});

test('Zugangscode: Ablauf, Widerruf und Nutzungsgrenze (auch bei zwei gleichzeitigen Verbrauchern)', () => {
  const now = Date.now();
  const made = accessCodes.createCode({ label: 'Grenze', maxUses: 1, expiresAt: now + 1000, now });
  const row = accessCodes.findUsable(made.code, now);
  assert.ok(row);
  assert.equal(accessCodes.findUsable(made.code, now + 2000), null, 'abgelaufen');
  assert.equal(accessCodes.consume(row.id, now), true);
  assert.equal(accessCodes.consume(row.id, now), false, 'der einzige Platz ist vergeben');
  assert.equal(accessCodes.findUsable(made.code, now), null, 'ausgeschöpft');
  const other = accessCodes.createCode({ label: 'Widerruf' });
  assert.ok(accessCodes.revoke(accessCodes.findUsable(other.code).id));
  assert.equal(accessCodes.findUsable(other.code), null);
  assert.throws(() => accessCodes.createCode({ label: '' }));
  assert.throws(() => accessCodes.createCode({ label: 'x', maxUses: 0 }));
  assert.throws(() => accessCodes.createCode({ label: 'x', expiresAt: 1 }));
});

test('Schema v9 ist angelegt', () => {
  assert.equal(db.pragma('user_version', { simple: true }), db.schemaVersion);
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name);
  for (const t of ['users', 'access_codes', 'login_challenges', 'sessions', 'user_data', 'security_log']) assert.ok(names.includes(t), t);
});
