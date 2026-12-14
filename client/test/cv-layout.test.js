// CV-Erkennung bei schwierigen Layouts (Beta-Verbesserungen): Spalten, Datumstabelle, Überschriften, Rollen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemsToText } from '../src/lib/profile/pdfText.js';
import { parseCv } from '../src/lib/profile/cvParse.js';

const it = (str, x, y, width = str.length * 5, height = 10) => ({ str, transform: [1, 0, 0, 1, x, y], width, height });

test('Zwei Spalten werden nacheinander gelesen, nicht quer', () => {
  const items = [
    // linke Seitenleiste
    it('Kenntnisse', 40, 700, 80), it('Python', 40, 680), it('SQL', 40, 660), it('Excel', 40, 640), it('Sprachen', 40, 600), it('Englisch C1', 40, 580),
    // rechte Hauptspalte
    it('Berufserfahrung', 260, 700, 100), it('06/2024 - 09/2024', 260, 680, 90), it('Praktikant, Beispiel GmbH', 260, 665, 130), it('Ausbildung', 260, 620, 70), it('10/2022 - heute', 260, 600, 80), it('B.Sc. Informatik, Uni Beispiel', 260, 585, 140),
  ];
  const text = itemsToText(items);
  assert.ok(text.indexOf('Englisch C1') < text.indexOf('Berufserfahrung'), text);
  const r = parseCv(text);
  assert.deepEqual(r.skills.map((s) => s.name).sort(), ['Excel', 'Python', 'SQL']);
  assert.equal(r.languages[0].name, 'Englisch');
  assert.equal(r.experience[0].organization, 'Beispiel GmbH');
  assert.equal(r.study[0].subject, 'Informatik');
});

test('Tabelle mit Datumsspalte links bleibt Zeile für Zeile zusammen', () => {
  const items = [];
  const rows = [['Berufserfahrung', ''], ['06/2024 - 09/2024', 'Praktikant, Beispiel GmbH'], ['01/2023 - 03/2023', 'Werkstudent, Muster AG'], ['Ausbildung', ''], ['10/2020 - 09/2023', 'B.Sc. Informatik, Uni Beispiel']];
  rows.forEach(([a, b], i) => {
    const y = 700 - i * 20;
    if (b) { items.push(it(a, 40, y, 90)); items.push(it(b, 200, y, 160)); } else items.push(it(a, 40, y, 90));
  });
  items.push(it('Kenntnisse', 40, 580, 80), it('Python, SQL', 40, 565, 60));
  const text = itemsToText(items);
  assert.match(text, /06\/2024 - 09\/2024 {3}Praktikant, Beispiel GmbH/);
  assert.equal(parseCv(text).experience.length, 2);
});

test('Überschrift außerhalb der Liste wird über Schriftgröße erkannt', () => {
  const items = [
    it('Mein Werdegang', 40, 700, 100, 16),
    it('06/2024 - 09/2024', 40, 680, 90), it('Praktikant, Beispiel GmbH', 40, 665, 130),
    it('Praktische Erfahrungen und Projekte', 40, 630, 180, 16),
    it('03/2023 - 05/2023', 40, 610, 90), it('Werkstudent, Muster AG', 40, 595, 110),
    it('Fließtext eins hier', 40, 560), it('Fließtext zwei hier', 40, 545), it('Fließtext drei hier', 40, 530),
  ];
  const text = itemsToText(items);
  assert.match(text, /^\u0001Mein Werdegang/);
  const r = parseCv(text);
  assert.equal(r.experience.length, 2);
});

test('Überschrift in Großbuchstaben ohne Listeneintrag', () => {
  const r = parseCv('MEIN WERDEGANG\n06/2024 - 09/2024\nPraktikant, Beispiel GmbH');
  assert.equal(r.experience.length, 1);
  assert.equal(r.experience[0].role, 'Praktikant');
});

test('Rollen werden an Rollenwörtern erkannt, auch ohne Rechtsform der Firma', () => {
  const r = parseCv('Berufserfahrung\n06/2024 - 09/2024\nSiemens, Praktikant\n01/2023 - 03/2023\nWerkstudent, Roland Berger, München');
  assert.deepEqual(r.experience.map((e) => [e.role, e.organization]), [['Praktikant', 'Siemens'], ['Werkstudent', 'Roland Berger']]);
});

test('Datenschutz: Einträge mit Link verlieren nur den Link, reine Kontaktzeilen fallen ganz weg', () => {
  const r = parseCv('Berufserfahrung\n06/2024 - 09/2024 Praktikant, Beispiel GmbH, www.beispiel.de\nMax Muster | max@example.org | +49 151 2345678\nGeboren am 01.02.2000');
  assert.equal(r.experience.length, 1);
  assert.equal(r.experience[0].organization, 'Beispiel GmbH');
  assert.doesNotMatch(JSON.stringify(r), /example|www\.|Muster|2345678|2000/);
});

test('Eine einzelne große Rollenzeile wird nicht zur Überschrift', () => {
  const r = parseCv('\u0001Werkstudent Projektmanagement\nBerufserfahrung\n06/2024 - 09/2024\nPraktikant, Beispiel GmbH');
  assert.equal(r.experience.length, 1);
});

test('Sehr viele oder ungültige Textstücke: kein Absturz, kurze Laufzeit', () => {
  const many = Array.from({ length: 300000 }, (_, i) => ({ str: 'ab', transform: [1, 0, 0, 1, (i * 7) % 500, (i % 2000) * 3], width: 10, height: 10 }));
  const t0 = Date.now();
  assert.equal(typeof itemsToText(many), 'string');
  assert.ok(Date.now() - t0 < 3000);
  assert.equal(itemsToText([{ str: 'a', transform: [1, 0, 0, 1, NaN, Infinity] }, { str: 'b', transform: [1, 0, 0, 1, 1e308, -1e308], width: 1e308 }, null]), 'b');
});

test('Sicherheitsprüfung: Nummer mit +Vorwahl, "geb.", nacktes Datum und Prototype-Namen', () => {
  const r = parseCv('Berufserfahrung\n2022 – heute\nPraktikant bei +49 151 2345678\nPraktikant\ngeb. 12.03.1999\n12.03.1999\nConstructor 2022 - heute');
  assert.doesNotMatch(JSON.stringify(r), /2345678|12\.03|1999|function/);
  assert.equal(parseCv('Berufserfahrung\n01.03.2024 - 30.06.2024\nPraktikant, Beispiel GmbH').experience.length, 1);
});

test('KI-Antwort: Einträge mit Kontaktdaten werden verworfen', async () => {
  const { parseAiJson } = await import('../src/lib/profile/cvAi.js');
  const r = parseAiJson(JSON.stringify({ experience: [{ organization: 'max@example.org', role: 'Praktikant' }, { organization: 'Beispiel GmbH', role: 'Analyst' }, { organization: 'Foo', role: 'x', keywords: ['+49 151 2345678'] }], skills: [{ name: 'Python' }] }));
  assert.deepEqual(r.experience.map((e) => e.organization), ['Beispiel GmbH']);
  assert.equal(r.skills.length, 1);
});

// Nachgebautes Layout eines englischen Ein-Seiten-CVs (erfundene Angaben): Firma links und Ort rechts in einer Zeile,
// darunter Rolle links und Zeitraum rechts, Überschriften größer gesetzt, Tabelle am Ende mit fetter Beschriftung
test('Ein-Seiten-CV mit rechts ausgerichteten Orten und Zeiträumen wird zeilenweise gelesen', () => {
  const L = 31; // linke Kante
  const R = 480; // rechte Spalte
  const row = (y, left, right, h = 10) => [it(left, L, y, left.length * 5, h), ...(right ? [it(right, R, y, right.length * 5, 10)] : [])];
  const items = [
    it('Erika Beispiel', 185, 801, 226, 22),
    it('erika@example.org · +49 151 2345678 · Berlin, Germany', 116, 784, 317, 11),
    ...row(757, 'Professional Experience', '', 14),
    ...row(737, 'Beispiel Consulting GmbH', 'Hamburg, Germany', 12),
    ...row(720, 'Corporate Student (Consulting)', 'Oct. 2024 - Present', 12),
    ...row(705, 'Leading IT due diligence workstreams for targets with 200-500 FTE and building Python tools for analysis'),
    ...row(670, 'Muster Instruments GmbH', 'Berlin, Germany', 12),
    ...row(653, 'Working Student (Software Engineering)', 'Mar. 2024 - Oct. 2025', 12),
    ...row(638, 'Replaced paper-based workflows with a C# and SQL routing module'),
    ...row(600, 'Education', '', 14),
    ...row(580, 'Universität Beispielstadt', 'Beispielstadt, Germany', 12),
    ...row(563, 'B.Sc. Business Informatics (Grade 1.8)', 'Oct. 2024 - Oct. 2027', 12),
    ...row(548, 'Exchange semester at Example University Singapore (Sep. 2026 - Dec. 2026)'),
    ...row(520, 'Leadership and Extracurricular Activities', '', 14),
    ...row(500, 'Beispiel Society e.V. (IT Board Member)', 'Apr. 2025 - Present', 12),
    ...row(485, 'Organizing networking events with 50+ participants'),
    ...row(450, 'Skills and Interests', '', 14),
    it('Languages', L, 430, 45, 10), it('German (native), English (C2)', 112, 430, 150, 10),
    it('Skills', L, 415, 28, 10), it('IT Due Diligence, PMO, Excel, Python, C#, SQL', 112, 415, 230, 10),
    it('Interests', L, 400, 40, 10), it('chess, running, quantitative finance', 112, 400, 170, 10),
  ];
  const text = itemsToText(items);
  assert.match(text, /Beispiel Consulting GmbH {3}Hamburg, Germany\nCorporate Student \(Consulting\) {3}Oct\. 2024 - Present/); // keine abgetrennte Randspalte
  const r = parseCv(text, { categories: ['Consulting', 'Banking & Finance'] });
  assert.deepEqual(r.experience.map((e) => [e.kind, e.role, e.organization, e.startMonth, e.endMonth, e.current]), [
    ['Werkstudent', 'Corporate Student (Consulting)', 'Beispiel Consulting GmbH', '2024-10', null, true],
    ['Werkstudent', 'Working Student (Software Engineering)', 'Muster Instruments GmbH', '2024-03', '2025-10', false],
    ['Ehrenamt', 'IT Board Member', 'Beispiel Society e.V.', '2025-04', null, true],
  ]);
  assert.deepEqual(r.study.map((s) => [s.degree, s.subject, s.university, s.startYear, s.endYear]), [['Bachelor', 'Business Informatics', 'Universität Beispielstadt', 2024, 2027]]);
  assert.deepEqual(r.languages, [{ name: 'Deutsch', level: 'Muttersprache' }, { name: 'Englisch', level: 'C2' }]);
  const skills = r.skills.map((s) => s.name);
  for (const want of ['IT Due Diligence', 'PMO', 'Excel', 'Python', 'C#', 'SQL']) assert.ok(skills.includes(want), want);
  assert.ok(!skills.includes('Due Diligence')); // nur die längere Schreibweise
  assert.ok(!skills.some((n) => /Languages|Interests|chess/i.test(n)), skills.join('|')); // Beschriftungen sind keine Fähigkeiten
  assert.doesNotMatch(JSON.stringify(r), /example\.org|2345678|Erika/);
});
