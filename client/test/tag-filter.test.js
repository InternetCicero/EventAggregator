import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  barTags,
  countTags,
  filterByTags,
  normalizeTag,
  readTags,
  searchTags,
  toggleTag,
  writeTags,
} from '../src/lib/tagFilter.js';

const events = [
  { id: 1, tags: ['uni', 'universität', 'wien'] },
  { id: 2, tags: ['universität'] },
  { id: 3, tags: ['consulting', 'hackathonhub'] },
  { id: 4, tags: ['hackathonhub'] },
  { id: 5, tags: [] },
  { id: 6 },
];

test('Schreibweisen werden zusammengeführt, ein Event zählt je Tag einmal (AC-8)', () => {
  assert.equal(normalizeTag(' Uni '), 'universität');
  assert.equal(normalizeTag('strategyand'), 'strategy&');
  const counts = countTags(events);
  assert.deepEqual(counts.find((c) => c.tag === 'universität'), { tag: 'universität', count: 2 });
  assert.ok(!counts.some((c) => c.tag === 'uni'));
});

test('Mehrfachauswahl verknüpft mit ODER (AC-1)', () => {
  assert.deepEqual(filterByTags(events, []).length, events.length);
  assert.deepEqual(filterByTags(events, ['universität']).map((e) => e.id), [1, 2]);
  assert.deepEqual(filterByTags(events, ['universität', 'consulting']).map((e) => e.id), [1, 2, 3]);
  assert.deepEqual(filterByTags(events, ['gibt-es-nicht']), []);
});

test('Zählung nach Häufigkeit, dann alphabetisch (AC-3, AC-4)', () => {
  assert.deepEqual(countTags(events), [
    { tag: 'hackathonhub', count: 2 },
    { tag: 'universität', count: 2 },
    { tag: 'consulting', count: 1 },
    { tag: 'wien', count: 1 },
  ]);
});

test('Leiste: ohne Herkunfts-Tags, begrenzt, gewählte immer dabei', () => {
  const counts = countTags(events);
  assert.deepEqual(barTags(counts, [], 2).map((c) => c.tag), ['universität', 'consulting']);
  // gewählter Herkunfts-Tag und gewählter Tag außerhalb der Top-Liste erscheinen trotzdem, mit Zahl
  assert.deepEqual(barTags(counts, ['hackathonhub', 'wien'], 1), [
    { tag: 'universität', count: 2 },
    { tag: 'hackathonhub', count: 2 },
    { tag: 'wien', count: 1 },
  ]);
  assert.deepEqual(barTags(counts, ['weg'], 0), [{ tag: 'weg', count: 0 }]);
});

test('Alle Tags: auch Herkunfts-Tags, durchsuchbar (AC-5)', () => {
  const counts = countTags(events);
  assert.ok(searchTags(counts, []).some((c) => c.tag === 'hackathonhub'));
  assert.deepEqual(searchTags(counts, [], 'HACK').map((c) => c.tag), ['hackathonhub']);
  assert.deepEqual(searchTags(counts, ['weg'], 'weg'), [{ tag: 'weg', count: 0 }]);
});

test('Umschalten und Adresse (AC-2, AC-6)', () => {
  assert.deepEqual(toggleTag([], 'Uni'), ['universität']);
  assert.deepEqual(toggleTag(['universität', 'wien'], 'uni'), ['wien']);
  const p = writeTags(new URLSearchParams('x=1&tag=alt'), ['consulting', 'strategy&']);
  assert.equal(p.get('x'), '1');
  assert.deepEqual(p.getAll('tag'), ['consulting', 'strategy&']);
  assert.deepEqual(readTags(new URLSearchParams(p.toString())), ['consulting', 'strategy&']);
  assert.deepEqual(readTags(new URLSearchParams('tag=uni&tag=universität&tag=')), ['universität']);
});
