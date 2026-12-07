import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, countExportable, escapeText, eventLines, eventTimes, eventUid, foldLine, icsFilename, parseLocal, utcStamp } from '../src/lib/ics.js';

const NOW = new Date(Date.UTC(2026, 11, 7, 9, 5, 3));
const base = { id: 42, title: 'Case Night', category: 'Workshop & Case Study', location: 'Frankfurt', source: 'HHL', url: 'https://example.com/e/42' };
const unfold = (text) => text.replace(/\r\n /g, '');
const field = (lines, name) => lines.find((l) => l.startsWith(name));

test('Maskieren: Backslash, Semikolon, Komma, Zeilenumbruch (AC-15)', () => {
  assert.equal(escapeText('Hallo, Welt; a\\b\nneu\r\nzwei'), 'Hallo\\, Welt\\; a\\\\b\\nneu\\nzwei');
  assert.equal(escapeText(null), '');
});

test('Falten bei 75 Oktetten, nie mitten im Zeichen, entfalten ergibt das Original (AC-12, AC-15)', () => {
  const line = `SUMMARY:${'Überraschung für Ärzte und Ökonomen '.repeat(6)}😀${'ß'.repeat(40)}`;
  const folded = foldLine(line);
  const parts = folded.split('\r\n');
  assert.ok(parts.length > 2);
  for (const [i, part] of parts.entries()) {
    assert.ok(new TextEncoder().encode(part).length <= 75, `Zeile ${i} zu lang`);
    if (i > 0) assert.ok(part.startsWith(' '));
  }
  assert.equal(unfold(folded), line);
  assert.equal(foldLine('kurz'), 'kurz');
});

test('Ganztags bei 00:00 und bei reinem Datum, Ende exklusiv am Folgetag (AC-13)', () => {
  for (const start_date of ['2026-12-08T00:00', '2026-12-08']) {
    const l = eventLines({ ...base, start_date }, NOW);
    assert.ok(l.includes('DTSTART;VALUE=DATE:20261208'));
    assert.ok(l.includes('DTEND;VALUE=DATE:20261209'));
  }
});

test('Mehrtägig ohne Uhrzeit deckt alle Tage ab; Monats- und Jahreswechsel (AC-13)', () => {
  const l = eventLines({ ...base, start_date: '2026-12-30T00:00', end_date: '2027-01-02T00:00' }, NOW);
  assert.ok(l.includes('DTSTART;VALUE=DATE:20261230'));
  assert.ok(l.includes('DTEND;VALUE=DATE:20270103'));
});

test('Mit Uhrzeit: Ortszeit ohne Zeitzone, ohne Ende Start + 2 Stunden, über Mitternacht (AC-13)', () => {
  let l = eventLines({ ...base, start_date: '2026-12-08T18:30' }, NOW);
  assert.ok(l.includes('DTSTART:20261208T183000'));
  assert.ok(l.includes('DTEND:20261208T203000'));
  l = eventLines({ ...base, start_date: '2026-12-08T23:00' }, NOW);
  assert.ok(l.includes('DTEND:20261209T010000'));
});

test('Mit Uhrzeit und Ende; ungültiges Ende fällt auf 2 Stunden zurück (AC-13)', () => {
  let l = eventLines({ ...base, start_date: '2026-12-08T09:00', end_date: '2026-12-08T17:15' }, NOW);
  assert.ok(l.includes('DTEND:20261208T171500'));
  l = eventLines({ ...base, start_date: '2026-12-08T09:00', end_date: '2026-12-08T08:00' }, NOW);
  assert.ok(l.includes('DTEND:20261208T110000'));
  // Enddatum ohne Uhrzeit an einem späteren Tag: Termin reicht durch diesen Tag
  l = eventLines({ ...base, start_date: '2026-12-08T09:00', end_date: '2026-12-10T00:00' }, NOW);
  assert.ok(l.includes('DTEND:20261211T000000'));
});

test('Pflichtfelder und stabile UID (AC-12, AC-14)', () => {
  const l = eventLines({ ...base, start_date: '2026-12-08T18:30' }, NOW);
  assert.equal(l[0], 'BEGIN:VEVENT');
  assert.equal(l.at(-1), 'END:VEVENT');
  assert.equal(field(l, 'UID:'), 'UID:event-42@student.laurenz-polanski.de');
  assert.equal(field(l, 'DTSTAMP:'), 'DTSTAMP:20261207T090503Z');
  assert.equal(eventUid({ id: 42 }), eventUid({ id: 42, title: 'anderer Titel' }));
  assert.equal(utcStamp(NOW), '20261207T090503Z');
});

test('Inhalt: Titel, Ort, Link nur mit https, Kategorie, Beschreibung mit Quelle und Rückverweis', () => {
  const e = { ...base, start_date: '2026-12-08T18:30', title: 'Über Käse, Wein; und mehr\nZeile 2', description: 'x'.repeat(2000), url: 'http://unsicher.example' };
  const l = eventLines(e, NOW);
  assert.equal(field(l, 'SUMMARY:'), 'SUMMARY:Über Käse\\, Wein\\; und mehr Zeile 2');
  assert.equal(field(l, 'LOCATION:'), 'LOCATION:Frankfurt');
  assert.equal(field(l, 'URL'), undefined); // kein http
  assert.equal(field(l, 'CATEGORIES:'), 'CATEGORIES:Workshop & Case Study');
  const desc = field(l, 'DESCRIPTION:');
  assert.ok(desc.includes('Quelle: HHL'));
  assert.ok(desc.includes('\\n\\n'), 'Absätze der Beschreibung als maskierte Zeilenumbrüche');
  assert.ok(desc.includes('https://student.laurenz-polanski.de/'));
  assert.ok(desc.length < 1000, 'Beschreibung wird gekürzt');
  assert.ok(desc.includes('…'));
  assert.equal(field(eventLines({ ...e, url: 'https://example.com/e/42' }, NOW), 'URL:'), 'URL:https://example.com/e/42');
});

test('Kalenderdatei: CRLF, Kopf, mehrere Termine, ungültige Daten ausgelassen (AC-12, AC-14)', () => {
  const text = buildCalendar(
    [
      { ...base, id: 1, start_date: '2026-12-08T18:30' },
      { ...base, id: 2, start_date: '2026-12-09' },
      { ...base, id: 3, start_date: 'kein Datum' },
      { ...base, id: 4, start_date: '2026-02-31T10:00' },
    ],
    NOW,
  );
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Student Hub//Events//DE\r\n'));
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(text), 'nur CRLF');
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal((text.match(/END:VEVENT/g) || []).length, 2);
  for (const line of text.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(countExportable([{ start_date: '2026-12-08' }, { start_date: 'x' }]), 1);
});

test('Datum lesen: gültig, ungültig, mit Sekunden und Leerzeichen', () => {
  assert.equal(parseLocal('2026-12-08T18:30:00').hasTime, true);
  assert.equal(parseLocal('2026-12-08 18:30').hasTime, true);
  assert.equal(parseLocal('2026-12-08T00:00').hasTime, false);
  assert.equal(parseLocal('2026-13-01'), null);
  assert.equal(parseLocal(''), null);
  assert.equal(eventTimes({ start_date: null }), null);
});

test('Dateiname', () => {
  assert.equal(icsFilename([{ title: 'Über Käse & Wein: Abend!' }]), 'uber-kase-wein-abend.ics');
  assert.equal(icsFilename([{ title: '!!!' }]), 'event.ics');
  assert.equal(icsFilename([{ title: 'a' }, { title: 'b' }]), 'student-hub-events.ics');
});
