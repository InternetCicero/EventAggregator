import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, parseAiJson, MAX_AI_CHARS } from '../src/lib/profile/cvAi.js';

const CATS = ['Consulting', 'Legal'];
const sample = {
  study: [{ degree: 'Master', subject: 'Informatik', university: 'Uni Beispiel', startYear: 2023, endYear: null, current: true }],
  experience: [{ kind: 'Werkstudent', organization: 'Beispiel GmbH', role: 'Analyse', startMonth: '2024-03', current: true, keywords: ['SQL'] }],
  skills: [{ name: 'Python', level: 2 }],
  languages: [{ name: 'Deutsch', level: 'Muttersprache' }],
  categories: ['Consulting', 'Unbekannt'],
};

test('Prompt: verbietet Name und Kontaktdaten, nennt Schema und Kategorien', () => {
  const p = buildPrompt(CATS);
  assert.match(p, /Name, E-Mail, Telefon, Adresse, Geburtsdatum/);
  assert.match(p, /"study"/);
  assert.match(p, /Consulting, Legal/);
  assert.doesNotMatch(buildPrompt([]), /nur aus dieser Liste/);
});

test('JSON in Fließtext und Codeblock wird gefunden und bereinigt', () => {
  const text = 'Gern!\n```json\n' + JSON.stringify(sample) + '\n```\nViel Erfolg {mit Klammern}';
  const r = parseAiJson(text, { categories: CATS });
  assert.equal(r.study[0].degree, 'Master');
  assert.equal(r.skills[0].name, 'Python');
  assert.deepEqual(r.categories, ['Consulting']);
});

test('Geschweifte Klammern in Strings und ein erster kaputter Anfang stören nicht', () => {
  const text = '{ kaputt ' + JSON.stringify({ skills: [{ name: 'a}b{c', level: 1 }] });
  assert.equal(parseAiJson(text).skills[0].name, 'a}b{c');
});

test('Fremde Felder, __proto__ und Goals werden nicht übernommen', () => {
  const text = '{"__proto__":{"polluted":1},"goals":[{"kind":"Gründen"}],"cities":{"primary":"X"},"skills":[{"name":"SQL"}],"cvImport":{"method":"pdf"}}';
  const r = parseAiJson(text);
  assert.deepEqual(Object.keys(r).sort(), ['categories', 'experience', 'languages', 'skills', 'study']);
  assert.equal({}.polluted, undefined);
  assert.equal(r.skills.length, 1);
});

test('Ungültige Werte fallen weg, Texte werden gekürzt, Skripte bleiben Text', () => {
  const r = parseAiJson(JSON.stringify({ study: [{ degree: 'Doktor', subject: '<script>alert(1)</script>'.padEnd(200, 'x'), startYear: 1900 }], skills: [{ name: 'S', level: 9 }] }));
  assert.equal(r.study[0].degree, null);
  assert.equal(r.study[0].startYear, null);
  assert.ok(r.study[0].subject.length <= 80);
  assert.equal(r.skills[0].level, null);
});

test('Fehler: leer, zu lang, kein JSON, nichts Brauchbares', () => {
  assert.throws(() => parseAiJson('  '), { code: 'empty' });
  assert.throws(() => parseAiJson('x'.repeat(MAX_AI_CHARS + 1)), { code: 'too-long' });
  assert.throws(() => parseAiJson('Das ist kein JSON'), { code: 'no-json' });
  assert.throws(() => parseAiJson('[1,2]'), { code: 'no-json' });
  assert.throws(() => parseAiJson('{"a":1}'), { code: 'nothing-usable' });
});

test('Viele offene Klammern: schnell und ohne Absturz', () => {
  const t0 = Date.now();
  assert.throws(() => parseAiJson('{'.repeat(50000)), { code: 'no-json' });
  assert.ok(Date.now() - t0 < 2000);
});
