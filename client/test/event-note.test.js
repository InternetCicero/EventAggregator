// Vorbelegung der Notiz für Event-Codes (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 7a)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventNote } from '../src/lib/network/eventNote.js';

const now = new Date('2026-12-15T12:00:00');
test('nimmt das Event von heute, mit Datum', () => {
  assert.equal(eventNote([{ title: 'Karrieremesse TU', start: '2026-12-15T10:00:00' }], now), 'Karrieremesse TU, 15.12.');
});
test('nimmt das nächstliegende Event und ignoriert ferne', () => {
  const items = [
    { title: 'Weit weg', start: '2026-12-30T10:00:00' },
    { title: 'Gestern', start: '2026-12-14T18:00:00' },
    { title: 'Heute', start: '2026-12-15T09:00:00' },
  ];
  assert.equal(eventNote(items, now), 'Heute, 15.12.');
  assert.equal(eventNote([items[0]], now), '');
});
test('kürzt lange Titel auf höchstens 60 Zeichen', () => {
  const note = eventNote([{ title: 'A'.repeat(100), start: '2026-12-15T10:00:00' }], now);
  assert.equal(Array.from(note).length, 60);
  assert.ok(note.endsWith('…, 15.12.'));
});
test('leere oder kaputte Eingaben ergeben keine Notiz', () => {
  assert.equal(eventNote([], now), '');
  assert.equal(eventNote(undefined, now), '');
  assert.equal(eventNote([{ title: 'X', start: 'kaputt' }, { start: '2026-12-15' }], now), '');
});
