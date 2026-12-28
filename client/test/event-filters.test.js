import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyEventFilters,
  facetCounts,
  filterEvents,
  matchesSearch,
  matchingRange,
  rangeDates,
  readFilters,
  removeFilter,
  writeFilters,
} from '../src/lib/eventFilters.js';

const ev = (id, o = {}) => ({ id, title: `Event ${id}`, category: 'Consulting', format: 'onsite', start_date: '2026-12-30T18:00', location: 'Berlin', source: 'manual', tags: [], ...o });
const EVENTS = [
  ev(1, { title: 'Case Study Abend', location: 'München', tags: ['consulting'] }),
  ev(2, { category: 'Hackathon', format: 'online', location: 'Online', source: 'HackathonHub', tags: ['hackathon'] }),
  ev(3, { category: 'Networking', start_date: '2027-01-20T18:00', tags: ['universität'] }),
];
const f = (o) => ({ ...emptyEventFilters, ...o });

test('Suche findet Umlaute in beiden Schreibweisen, alle Wörter müssen passen', () => {
  assert.ok(matchesSearch(EVENTS[0], 'muenchen'));
  assert.ok(matchesSearch(EVENTS[0], 'case MÜNCHEN'));
  assert.ok(!matchesSearch(EVENTS[0], 'case berlin'));
});

test('Kategorien sind ODER, Facetten untereinander UND', () => {
  assert.equal(filterEvents(EVENTS, f({ categories: ['Consulting', 'Hackathon'] })).length, 2);
  assert.equal(filterEvents(EVENTS, f({ categories: ['Consulting', 'Hackathon'], format: 'online' })).length, 1);
});

test('Ort: Stadt aus der Tabelle, Online', () => {
  assert.deepEqual(filterEvents(EVENTS, f({ ort: 'München' })).map((e) => e.id), [1]);
  assert.deepEqual(filterEvents(EVENTS, f({ ort: 'Online' })).map((e) => e.id), [2]);
});

test('Zeitraum überlappt, Tags und Quelle', () => {
  assert.deepEqual(filterEvents(EVENTS, f({ from: '2027-01-01', to: '2027-01-31' })).map((e) => e.id), [3]);
  assert.deepEqual(filterEvents(EVENTS, f({ tags: ['universität'] })).map((e) => e.id), [3]);
  assert.deepEqual(filterEvents(EVENTS, f({ source: 'Eingereicht' })).map((e) => e.id), [1, 3]);
});

test('Zähler einer Facette ignorieren deren eigene Auswahl', () => {
  const c = facetCounts(EVENTS, f({ categories: ['Hackathon'] }));
  assert.equal(c.categories.get('Consulting'), 1);
  assert.equal(c.categories.get('Hackathon'), 1);
  assert.equal(c.format.get('online'), 1);
  assert.equal(c.format.get('onsite'), undefined);
});

test('Schnellauswahl: Wochenende und Heute', () => {
  const fri = new Date(2026, 11, 25); // Freitag
  assert.deepEqual(rangeDates('weekend', fri), { from: '2026-12-26', to: '2026-12-27' });
  assert.deepEqual(rangeDates('weekend', new Date(2026, 11, 27)), { from: '2026-12-27', to: '2026-12-27' });
  assert.deepEqual(rangeDates('weekend', new Date(2026, 11, 26)), { from: '2026-12-26', to: '2026-12-27' });
  assert.deepEqual(rangeDates('today', fri), { from: '2026-12-25', to: '2026-12-25' });
  assert.equal(matchingRange('2026-12-26', '2026-12-27', fri), 'weekend');
});

test('Adresse: schreiben und lesen ergibt dieselben Filter', () => {
  const x = f({ search: 'case', categories: ['Consulting', 'Hackathon'], format: 'online', ort: 'Berlin', from: '2026-12-01', to: '2026-12-31', source: 'HackathonHub', tags: ['universität'] });
  const params = writeFilters(new URLSearchParams('ansicht=karte'), x);
  assert.equal(params.get('ansicht'), 'karte');
  assert.deepEqual(readFilters(params), x);
  assert.deepEqual(readFilters(writeFilters(params, emptyEventFilters)), emptyEventFilters);
});

test('Filter entfernen', () => {
  const x = f({ from: '2026-12-01', to: '2026-12-31', tags: ['universität', 'x'], format: 'online' });
  assert.equal(removeFilter(x, 'range').from, '');
  assert.deepEqual(removeFilter(x, 'tag:universität').tags, ['x']);
  assert.equal(removeFilter(x, 'format').format, '');
});
