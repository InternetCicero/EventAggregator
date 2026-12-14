// Vorschläge übernehmen (Spec 2026-12-11-profil-v2, 6.3) und PDF-Textaufbereitung (6.1)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applySuggestions, buildSuggestions, describe, hasSuggestions } from '../src/lib/profile/cvSuggest.js';
import { itemsToText } from '../src/lib/profile/pdfText.js';
import { emptyProfile } from '../src/lib/matching/profile.js';

const CATEGORIES = ['Consulting', 'Legal', 'Networking'];
const parsed = {
  study: [{ degree: 'Master', subject: 'Wirtschaftsinformatik', university: 'TU Dresden', startYear: 2024, endYear: null, current: true }],
  experience: [{ kind: 'Praktikum', organization: 'Beispiel GmbH', role: 'Praktikant', startMonth: '2025-03', endMonth: '2025-08', current: false, keywords: [] }],
  skills: [{ name: 'Python', level: 3 }, { name: 'SQL', level: null }],
  languages: [{ name: 'Deutsch', level: 'Muttersprache' }],
  categories: ['Consulting', 'Legal'],
};

test('Vorschläge: nichts Vorhandenes erneut, ausgeschlossene Kategorien nicht, Groß-/Kleinschreibung egal', () => {
  const draft = { ...emptyProfile(), skills: [{ name: 'python', level: 1 }], categories: ['Consulting'], excludedCategories: ['Legal'] };
  const s = buildSuggestions(parsed, draft);
  assert.deepEqual(s.skills.map((x) => x.name), ['SQL']);
  assert.deepEqual(s.categories, []);
  assert.equal(s.study.length, 1);
  assert.ok(hasSuggestions(s));
  assert.ok(!hasSuggestions(buildSuggestions(parsed, applySuggestions(draft, s, { study: [0], experience: [0], skills: [0], languages: [0] }, { method: 'text', categories: CATEGORIES }).draft)));
});

test('Vorschläge: nur so viele, wie noch ins Profil passen', () => {
  const full = { ...emptyProfile(), skills: Array.from({ length: 29 }, (_, i) => ({ name: `S${i}`, level: null })) };
  const s = buildSuggestions({ skills: [{ name: 'A', level: null }, { name: 'B', level: null }] }, full);
  assert.deepEqual(s.skills.map((x) => x.name), ['A']);
});

test('Übernehmen: nur Abgehaktes, Weg und Datum vermerkt, Rest des Profils unverändert, nichts vom CV-Text', () => {
  const draft = { ...emptyProfile(), keywords: ['case'], updatedAt: '2026-01-01' };
  const s = buildSuggestions(parsed, draft);
  const { draft: next, added } = applySuggestions(draft, s, { skills: [1], categories: [0], study: [] }, { method: 'pdf', today: new Date('2026-12-13T10:00:00Z'), categories: CATEGORIES });
  assert.equal(added, 2);
  assert.deepEqual(next.skills, [{ name: 'SQL', level: null }]);
  assert.deepEqual(next.categories, ['Consulting']);
  assert.deepEqual(next.study, []);
  assert.deepEqual(next.keywords, ['case']);
  assert.deepEqual(next.cvImport, { method: 'pdf', importedAt: '2026-12-13' });
  assert.equal(next.updatedAt, '2026-01-01', 'gespeichert wird erst mit "Profil speichern"');
});

test('Übernehmen ohne Auswahl ändert nichts', () => {
  const draft = emptyProfile();
  const r = applySuggestions(draft, buildSuggestions(parsed, draft), {}, { method: 'text', categories: CATEGORIES });
  assert.equal(r.added, 0);
  assert.equal(r.draft, draft);
});

test('Übernehmen bereinigt: unbekannte Kategorien und Werte fallen weg', () => {
  const evil = { categories: ['Gibtsnicht'], skills: [{ name: '<b>x</b>'.repeat(40), level: 9 }] };
  const draft = emptyProfile();
  const { draft: next } = applySuggestions(draft, buildSuggestions(evil, draft), { categories: [0], skills: [0] }, { method: 'text', categories: CATEGORIES });
  assert.deepEqual(next.categories, []);
  assert.equal(next.skills[0].level, null);
  assert.ok(next.skills[0].name.length <= 60);
});

test('Beschreibung je Eintrag ist lesbar', () => {
  assert.equal(describe('study', parsed.study[0]), 'Master, Wirtschaftsinformatik, TU Dresden, 2024–heute');
  assert.equal(describe('skills', parsed.skills[0]), 'Python (sehr gut)');
  assert.equal(describe('languages', parsed.languages[0]), 'Deutsch (Muttersprache)');
  assert.equal(describe('experience', parsed.experience[0]), 'Praktikum, Praktikant, Beispiel GmbH, 2025-03–2025-08');
});

test('PDF-Textstücke werden zu Zeilen: Zeilenwechsel, Spaltenabstand, Wörter in einer Zeile', () => {
  const it = (str, x, y, width = 40) => ({ str, transform: [1, 0, 0, 1, x, y], width });
  const text = itemsToText([it('Ausbildung', 50, 700), it('10/2020', 50, 680, 35), it('B.Sc.', 140, 680, 25), it('Informatik', 168, 680, 45), { str: 5 }, null]);
  assert.equal(text, 'Ausbildung\n10/2020   B.Sc. Informatik');
});
