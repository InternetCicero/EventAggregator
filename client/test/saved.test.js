import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SAVED,
  SAVED_KEY,
  addItem,
  cleanup,
  hasItem,
  isExpired,
  isPast,
  parseSaved,
  readItems,
  removeItem,
  serializeSaved,
  snapshot,
  sortItems,
  writeItems,
} from '../src/lib/saved.js';

const ev = (id, extra = {}) => ({ id, title: `Event ${id}`, category: 'Networking', start_date: '2026-12-10T18:00', location: 'Berlin', url: 'https://example.com/e', source: 'HHL', ...extra });
const NOW = new Date('2026-12-07T10:00:00Z');

test('Auszug: nur nötige Felder, gekürzt, nur https-Links, ohne Nummer oder Titel kein Auszug (AC-8)', () => {
  const s = snapshot({ ...ev(7), description: `${'x '.repeat(900)}`, url: 'http://unsicher', tags: ['geheim'], extra: 'egal' }, NOW);
  assert.equal(s.id, 7);
  assert.equal(s.url, null);
  assert.ok(s.description.length <= 600);
  assert.equal(s.savedAt, '2026-12-07');
  assert.deepEqual(Object.keys(s).sort(), ['category', 'description', 'end_date', 'format', 'id', 'location', 'savedAt', 'source', 'start_date', 'title', 'url']);
  assert.equal(snapshot({ title: 'ohne Nummer' }), null);
  assert.equal(snapshot({ id: 3, title: '  ' }), null);
  assert.equal(snapshot({ id: -1, title: 'x' }), null);
});

test('Merken, doppelt merken, entfernen (AC-8)', () => {
  let r = addItem([], ev(1), NOW);
  assert.deepEqual([r.ok, r.reason, r.items.length], [true, 'added', 1]);
  r = addItem(r.items, ev(1), NOW);
  assert.deepEqual([r.ok, r.reason, r.items.length], [true, 'exists', 1]);
  assert.equal(hasItem(r.items, '1'), true);
  assert.deepEqual(removeItem(r.items, 1), []);
  assert.deepEqual(removeItem(r.items, 99).length, 1);
});

test('Grenze von 200 Einträgen mit eigener Meldung (AC-10)', () => {
  let items = [];
  for (let i = 1; i <= MAX_SAVED; i++) items = addItem(items, ev(i), NOW).items;
  assert.equal(items.length, MAX_SAVED);
  const r = addItem(items, ev(999), NOW);
  assert.deepEqual([r.ok, r.reason, r.items.length], [false, 'limit', MAX_SAVED]);
  // bereits Gemerktes bleibt auch bei voller Liste "ok"
  assert.equal(addItem(items, ev(5), NOW).ok, true);
});

test('Aufräumen: 14 Tage nach dem Ende, der 14. Tag zählt noch (AC-10)', () => {
  const item = { ...snapshot(ev(1, { start_date: '2026-12-01T10:00', end_date: '2026-12-03T00:00' }), NOW) };
  assert.equal(isExpired(item, '2026-12-17'), false); // 14 Tage nach dem 03.12.
  assert.equal(isExpired(item, '2026-12-18'), true);
  assert.equal(isPast(item, '2026-12-03'), false);
  assert.equal(isPast(item, '2026-12-04'), true);
  // ohne Enddatum zählt der Starttag
  const single = snapshot(ev(2, { start_date: '2026-12-01T10:00' }), NOW);
  assert.equal(isExpired(single, '2026-12-15'), false);
  assert.equal(isExpired(single, '2026-12-16'), true);
  assert.equal(cleanup([item, single], '2026-12-18').length, 0);
  assert.equal(cleanup([item, single], '2026-12-16').length, 1);
  // ohne Datum wird nichts automatisch entfernt
  assert.equal(isExpired({ start_date: '', end_date: null }, '2030-01-01'), false);
});

test('Sortierung nach Start, bei Gleichstand nach Nummer (AC-9)', () => {
  const list = [ev(3, { start_date: '2026-12-12T10:00' }), ev(2, { start_date: '2026-12-10T10:00' }), ev(1, { start_date: '2026-12-10T10:00' })].map((e) => snapshot(e, NOW));
  assert.deepEqual(sortItems(list).map((i) => i.id), [1, 2, 3]);
});

test('Lesen: kaputte Daten, fremde Version, Duplikate, Altformat als Liste (AC-11)', () => {
  assert.deepEqual(parseSaved('kein json'), []);
  assert.deepEqual(parseSaved(null), []);
  assert.deepEqual(parseSaved(JSON.stringify({ version: 99, items: [ev(1)] })), []);
  assert.deepEqual(parseSaved(JSON.stringify({ version: 1, items: [ev(1), ev(1), { id: 'x' }, null, 5, ev(2)] })).map((i) => i.id), [1, 2]);
  assert.deepEqual(parseSaved(JSON.stringify([ev(4)])).map((i) => i.id), [4]);
  const roundtrip = parseSaved(serializeSaved([snapshot(ev(1), NOW)]));
  assert.equal(roundtrip[0].title, 'Event 1');
});

test('Speicher: lesen und schreiben, gesperrter Speicher wirft nie (AC-11)', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  assert.equal(writeItems(storage, [snapshot(ev(1, { start_date: '2026-12-10T10:00' }), NOW)]), true);
  assert.ok(data.has(SAVED_KEY));
  assert.equal(readItems(storage, '2026-12-07').length, 1);
  assert.equal(readItems(storage, '2027-06-01').length, 0); // abgelaufen
  const broken = { getItem: () => { throw new Error('gesperrt'); }, setItem: () => { throw new Error('gesperrt'); } };
  assert.equal(writeItems(broken, []), false);
  assert.deepEqual(readItems(broken, '2026-12-07'), []);
});
