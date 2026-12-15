import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { chunk, contactsFromCsv, contactsFromVcf, dedupe, hashContacts, linkedinSlug, normalizeEmail, readContactFile, readZipEntries } from '../src/lib/network/importers.js';

const LINKEDIN = `Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Anna,Muster,https://www.linkedin.com/in/anna-muster,,Firma,Analystin,01 Nov 2026
"Bernd ""B""",Beispiel,https://de.linkedin.com/in/bernd-b/?trk=x,bernd@example.org,"Acme, Inc.",Dev,02 Nov 2026
Ohne,Daten,,,,,
`;

test('Normalformen', () => {
  assert.equal(normalizeEmail(' Anna@Example.ORG '), 'anna@example.org');
  assert.equal(normalizeEmail('kein-mail'), null);
  assert.equal(linkedinSlug('https://de.linkedin.com/in/Bernd-B/?trk=x'), 'bernd-b');
  assert.equal(linkedinSlug('https://example.org/in/x'), null);
});

test('LinkedIn-CSV: Hinweistext, Anführungszeichen, Kommas, Zeilen ohne Daten', () => {
  const c = contactsFromCsv(LINKEDIN);
  assert.equal(c.length, 2);
  assert.deepEqual(c[0], { name: 'Anna Muster', emails: [], linkedin: 'anna-muster' });
  assert.equal(c[1].name, 'Bernd "B" Beispiel');
  assert.deepEqual(c[1].emails, ['bernd@example.org']);
  assert.equal(c[1].linkedin, 'bernd-b');
});

test('LinkedIn-CSV mit kurzem Hinweistext vor der Kopfzeile', () => {
  const csv = 'Notes:\n"Manche E-Mail-Adressen fehlen."\n\nFirst Name,Last Name,URL,Email Address\nIda,M,https://www.linkedin.com/in/ida-m,\n';
  assert.equal(contactsFromCsv(csv).length, 1);
});

test('Google-CSV mit Semikolon und mehreren E-Mail-Spalten', () => {
  const csv = 'First Name;Last Name;E-mail 1 - Value;E-mail 2 - Value\nCara;C;cara@example.org;c2@example.org\n';
  assert.deepEqual(contactsFromCsv(csv)[0].emails, ['cara@example.org', 'c2@example.org']);
});

test('vCard: gefaltete Zeilen, mehrere Karten, LinkedIn-URL', () => {
  const vcf = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Dora\r\n D\r\nEMAIL;TYPE=INTERNET:dora@example.org\r\nURL:https://www.linkedin.com/in/dora-d\r\nEND:VCARD\r\nBEGIN:VCARD\r\nFN:Leer\r\nEND:VCARD\r\n';
  const c = contactsFromVcf(vcf);
  assert.equal(c.length, 1);
  assert.deepEqual(c[0].emails, ['dora@example.org']);
  assert.equal(c[0].linkedin, 'dora-d');
});

// Minimales ZIP mit einem deflate-Eintrag und einem gespeicherten
function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, content, method] of files) {
    const raw = Buffer.from(content);
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const nameBuf = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    parts.push(local, nameBuf, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(method, 10);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(raw.length, 24);
    c.writeUInt16LE(nameBuf.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...parts, cd, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}

test('ZIP: deflate und gespeichert, nur gewünschte Dateien', async () => {
  const buf = zip([['Profile.csv', 'x', 8], ['Connections.csv', LINKEDIN, 8], ['sub/Contacts.csv', 'Email Address\nz@example.org\n', 0]]);
  const e = await readZipEntries(buf, ['connections.csv', 'contacts.csv']);
  assert.deepEqual(Object.keys(e).sort(), ['connections.csv', 'contacts.csv']);
  assert.equal(contactsFromCsv(e['connections.csv']).length, 2);
  await assert.rejects(() => readZipEntries(new TextEncoder().encode('kein zip').buffer, ['a']), /keine ZIP/);
});

test('readContactFile: ZIP ohne Connections.csv gibt einen verständlichen Fehler', async () => {
  const f = { name: 'export.zip', size: 10, arrayBuffer: async () => zip([['Profile.csv', 'x', 8]]) };
  await assert.rejects(() => readContactFile(f), /Connections\.csv/);
  const ok = await readContactFile({ name: 'Basic_LinkedInDataExport.zip', size: 10, arrayBuffer: async () => zip([['Connections.csv', LINKEDIN, 8]]) });
  assert.equal(ok.source, 'LinkedIn');
  assert.equal(ok.contacts.length, 2);
});

test('Hashes: nur SHA-256 der Normalform, ohne Doppelte; Pakete von höchstens 2000', async () => {
  const c = dedupe([...contactsFromCsv(LINKEDIN), { name: 'Doppelt', emails: ['bernd@example.org'], linkedin: null }]);
  assert.equal(c.length, 2);
  const h = await hashContacts(c);
  assert.equal(h.length, 3);
  assert.ok(h.every((x) => /^[0-9a-f]{64}$/.test(x.h)));
  const { createHash } = await import('node:crypto');
  assert.equal(h.find((x) => x.k === 'e').h, createHash('sha256').update('bernd@example.org').digest('hex'));
  assert.equal(chunk(Array.from({ length: 4500 }, (_, i) => i)).map((x) => x.length).join(), '2000,2000,500');
});
