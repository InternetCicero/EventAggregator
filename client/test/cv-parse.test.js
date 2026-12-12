// Regelbasierte CV-Erkennung (Spec 2026-12-11-profil-v2, 6.2, AC-3, AC-4). Nur erfundene Beispiel-CVs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseCv, isEmptyResult, MAX_CV_CHARS } from '../src/lib/profile/cvParse.js';
import { sanitizeProfile } from '../src/lib/matching/profile.js';

const CATEGORIES = ['Workshop & Case Study', 'Hackathon', 'Networking', 'Consulting', 'Banking & Finance', 'Start-up & Venture Capital', 'Corporate & Industry', 'Legal'];
const fixture = (name) => fs.readFileSync(new URL(`./fixtures/cv/${name}`, import.meta.url), 'utf8');
const parse = (name) => parseCv(fixture(name), { categories: CATEGORIES });
const names = (list) => list.map((x) => x.name);

test('Deutscher tabellarischer CV: Studium ohne Abitur, mit Jahren und laufend', () => {
  const r = parse('de-tabellarisch.txt');
  assert.deepEqual(r.study, [
    { degree: 'Master', subject: 'Wirtschaftsinformatik', university: 'Technische Universität Dresden', startYear: 2024, endYear: null, current: true },
    { degree: 'Bachelor', subject: 'Betriebswirtschaftslehre', university: 'Universität Leipzig', startYear: 2020, endYear: 2024, current: false },
  ]);
});

test('Deutscher CV: Erfahrung mit Art, Rolle, Organisation (auch aus der Folgezeile), Monaten und Schlagworten', () => {
  const [praktikum, werkstudent, ehrenamt] = parse('de-tabellarisch.txt').experience;
  assert.deepEqual(praktikum, {
    kind: 'Praktikum', organization: 'Beispiel Consulting GmbH', role: 'Praktikant Strategy & Operations',
    startMonth: '2025-03', endMonth: '2025-08', current: false, keywords: ['Marktanalyse', 'Financial Modeling', 'Excel', 'PowerPoint'],
  });
  assert.equal(werkstudent.kind, 'Werkstudent');
  assert.equal(werkstudent.organization, 'Muster Bank AG');
  assert.equal(werkstudent.startMonth, '2024-11');
  assert.equal(werkstudent.current, true);
  assert.ok(werkstudent.keywords.includes('Power BI'));
  // Nur Jahre angegeben: kein erfundener Monat
  assert.deepEqual([ehrenamt.kind, ehrenamt.role, ehrenamt.startMonth], ['Ehrenamt', 'Vorstand Finanzen', null]);
});

test('Deutscher CV: Fähigkeiten mit Niveau, mehrdeutiges "R" nur im Kenntnisse-Abschnitt, Hobbys sind keine Fähigkeiten', () => {
  const r = parse('de-tabellarisch.txt');
  const byName = Object.fromEntries(r.skills.map((s) => [s.name, s.level]));
  assert.equal(byName.Python, 3);
  assert.equal(byName.SQL, 2);
  assert.equal(byName.R, 1);
  for (const s of ['Excel', 'Tableau', 'Scrum', 'Design Thinking', 'Power BI']) assert.ok(s in byName, s);
  assert.ok(!('Venture Capital' in byName), 'Interessen-Abschnitt liefert keine Fähigkeiten');
  assert.ok(!('Klettern' in byName));
  assert.deepEqual(r.languages, [
    { name: 'Deutsch', level: 'Muttersprache' },
    { name: 'Englisch', level: 'C1' },
    { name: 'Spanisch', level: 'A2' },
  ]);
  assert.ok(r.categories.includes('Consulting'));
  assert.ok(r.categories.includes('Start-up & Venture Capital'));
});

test('Englischer Lebenslauf: Zeitraum am Zeilenende, "at", Niveau-Gruppen, englische Sprachnamen', () => {
  const r = parse('en-resume.txt');
  assert.deepEqual(r.study.map((s) => [s.degree, s.subject, s.university, s.startYear, s.current]), [
    ['Master', 'Finance', 'London Business School', 2022, true],
    ['Bachelor', 'Economics', 'University of Mannheim', 2019, false],
  ]);
  assert.deepEqual(r.experience.map((e) => [e.kind, e.role, e.organization, e.startMonth, e.endMonth]), [
    ['Praktikum', 'Investment Banking Summer Analyst', 'Example Capital Ltd', '2024-06', '2024-08'],
    ['Werkstudent', 'Working Student', 'Fintech Startup Example Inc.', '2023-01', '2023-12'],
  ]);
  const byName = Object.fromEntries(r.skills.map((s) => [s.name, s.level]));
  assert.deepEqual([byName.Excel, byName.VBA, byName.Python, byName.Bloomberg, byName['Capital IQ']], [3, 3, 3, 1, 1]);
  assert.deepEqual(r.languages, [
    { name: 'Englisch', level: 'Muttersprache' },
    { name: 'Deutsch', level: 'C1' },
    { name: 'Französisch', level: 'B1' },
  ]);
  assert.ok(r.categories.includes('Banking & Finance'));
});

test('CV ohne Überschriften: Studium, Praktikum mit Zeitraum mitten in der Zeile, Inline-Abschnitte', () => {
  const r = parse('de-ohne-ueberschriften.txt');
  assert.deepEqual(r.study, [{ degree: 'Staatsexamen', subject: 'Rechtswissenschaften', university: 'Universität Heidelberg', startYear: 2021, endYear: null, current: true }]);
  assert.deepEqual(r.experience.map((e) => [e.kind, e.role, e.organization, e.startMonth, e.endMonth]), [
    ['Praktikum', 'Praktikum in einer Wirtschaftskanzlei', 'Beispiel & Partner Rechtsanwälte mbB', '2024-07', '2024-09'],
  ]);
  assert.deepEqual(names(r.skills), ['MS Office', 'DATEV']);
  assert.deepEqual(r.languages, [{ name: 'Englisch', level: 'C1' }, { name: 'Französisch', level: 'B2' }]);
  assert.deepEqual(r.categories, ['Legal']);
});

test('AC-4: Name, E-Mail, Telefon, Adresse, Geburtsdatum und Links tauchen nirgends im Ergebnis auf', () => {
  const pii = ['Mustermann', 'Musterfrau', 'JANE', 'Doe', 'example.org', 'example.com', 'example.de', '23456789', '7946', '1234567', 'Musterstraße', '01067', '01.02.2001', 'linkedin', 'London, UK'];
  for (const f of ['de-tabellarisch.txt', 'en-resume.txt', 'de-ohne-ueberschriften.txt']) {
    const json = JSON.stringify(parse(f));
    for (const p of pii) assert.ok(!json.includes(p), `${f}: ${p}`);
  }
});

test('Ergebnis passt ins Profil v2 und übersteht die Bereinigung unverändert', () => {
  for (const f of ['de-tabellarisch.txt', 'en-resume.txt', 'de-ohne-ueberschriften.txt']) {
    const r = parse(f);
    const p = sanitizeProfile({ study: r.study, experience: r.experience, skills: r.skills, languages: r.languages, categories: r.categories }, { categories: CATEGORIES });
    for (const k of ['study', 'experience', 'skills', 'languages', 'categories']) assert.deepEqual(p[k], r[k], `${f}: ${k}`);
  }
});

test('Leere, unpassende und sehr lange Eingaben: kein Absturz, nichts erfunden, schnell', () => {
  for (const input of ['', null, undefined, 42, 'Hallo Welt', '••••\n\n----', 'Ich mag Katzen und Kaffee.']) {
    assert.ok(isEmptyResult(parseCv(input)), String(input));
  }
  const long = `${fixture('de-tabellarisch.txt')}\n`.repeat(200) + 'x'.repeat(100000);
  const t0 = performance.now();
  const r = parseCv(long, { categories: CATEGORIES });
  assert.ok(performance.now() - t0 < 1000, 'unter einer Sekunde');
  assert.ok(r.skills.length <= 30 && r.experience.length <= 15 && r.study.length <= 4);
  assert.ok(MAX_CV_CHARS === 30000);
});

test('Datumsformate: MM/JJJJ, MM.JJJJ, JJJJ-MM, Monatsnamen, seit, bis heute', () => {
  const cv = [
    'Berufserfahrung',
    '01/2023 - 06/2023 Praktikum, Alpha GmbH',
    '2022-02 bis 2022-04 Werkstudent, Beta AG',
    'März 2021 – Mai 2021 Praktikum, Gamma SE',
    'Oct 2020 to Dec 2020 Intern, Delta Inc.',
    'seit 09.2024 Werkstudentin, Epsilon KG',
    '05/2024 – heute Projekt, Zeta e.V.',
  ].join('\n');
  const months = parseCv(cv).experience.map((e) => [e.startMonth, e.endMonth, e.current]);
  assert.deepEqual(months, [
    ['2023-01', '2023-06', false],
    ['2022-02', '2022-04', false],
    ['2021-03', '2021-05', false],
    ['2020-10', '2020-12', false],
    ['2024-09', null, true],
    ['2024-05', null, true],
  ]);
});

test('Unsinn-Eingaben bleiben schnell (keine teuren Muster): Ziffern, Punkte, Aufzählungszeichen', () => {
  for (const input of ['1'.repeat(30000), 'a.'.repeat(15000) + '@', '• '.repeat(15000), 'a:'.repeat(15000), '2020 - '.repeat(4000)]) {
    const t0 = performance.now();
    parseCv(input);
    assert.ok(performance.now() - t0 < 500, input.slice(0, 10));
  }
});

test('Lange Zeile aus Zeilentrennern (U+2028) wirft nicht', () => {
  assert.doesNotThrow(() => parseCv(' '.repeat(1000)));
  assert.ok(isEmptyResult(parseCv(' '.repeat(1000))));
});
