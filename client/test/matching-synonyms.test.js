// Synonyme und Wortformen in der Empfehlung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchTerm } from '../src/lib/matching/normalize.js';
import { rankEvents } from '../src/lib/matching/index.js';
import { emptyProfile } from '../src/lib/matching/profile.js';

test('Wortformen und Synonyme treffen, fremde Wörter nicht', () => {
  assert.equal(matchTerm('Gründung und Finanzierung', 'gründen'), 'exact');
  assert.equal(matchTerm('Einführung in Machine Learning', 'ML'), 'synonym');
  assert.equal(matchTerm('Abend zu M&A und Private Equity', 'Mergers & Acquisitions'), 'synonym');
  assert.equal(matchTerm('Unternehmensberatung live', 'Consulting'), 'synonym');
  assert.equal(matchTerm('Keynote', 'EY'), null);
  assert.equal(matchTerm('Research Day', 'R'), null);
  assert.equal(matchTerm('Kochabend', 'Consulting'), null);
  assert.equal(matchTerm('', 'x'), null);
});

const TODAY = '2026-12-14';
const ev = (o) => ({ id: 1, title: 'x', description: '', category: 'Sonstiges', format: 'onsite', location: 'Berlin', start_date: '2026-12-20T18:00', end_date: null, tags: [], source: 'Q', ...o });
const prof = (o) => ({ ...emptyProfile(), cities: { primary: 'Berlin', secondary: '' }, ...o });
const score = (event, p) => [...rankEvents([event], p, { today: TODAY }).top, ...rankEvents([event], p, { today: TODAY }).maybe][0];

test('Schlagwort "ML" findet ein Event mit "Machine Learning" im Tag, etwas schwächer als das Wort selbst', () => {
  const p = prof({ keywords: ['ML'] });
  const syn = score(ev({ tags: ['Machine Learning'] }), p);
  const exact = score(ev({ tags: ['ML'] }), p);
  assert.ok(syn && exact);
  assert.ok(exact.score > syn.score);
  assert.ok(syn.reasons.some((r) => r.includes('„ML“ als Tag')));
});

test('Fähigkeit "Datenanalyse" trifft "Data Analytics" im Titel; Ziel "Beratung" trifft Kategorie Consulting', () => {
  const a = score(ev({ title: 'Data Analytics Abend' }), prof({ keywords: ['x'], skills: [{ name: 'Datenanalyse', level: 2 }] }));
  assert.ok(a.reasons.some((r) => r.includes('Datenanalyse')));
  const b = score(ev({ category: 'Consulting' }), prof({ goals: [{ kind: 'Praktikum finden', field: 'Beratung', horizon: null, note: '' }] }));
  assert.ok(b.reasons.some((r) => r.includes('Ziel')));
});
