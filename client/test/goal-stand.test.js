// Stand je Ziel (Spec 2026-12-14-ziele-level, AC-2 bis AC-5, AC-13, AC-14)
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProfile } from '../src/lib/matching/profile.js';
import { goalStand, goalStands, BLOCKS, STAGES } from '../src/lib/profile/goalStand.js';

const goal = (o = {}) => ({ kind: 'Praktikum finden', field: 'Consulting', horizon: null, note: '', ...o });
const prof = (o = {}) => ({ ...emptyProfile(), ...o });
const study = [{ degree: 'Bachelor', subject: 'BWL', university: 'Uni Beispiel', startYear: 2024, endYear: null, current: true }];
const station = (o = {}) => ({ kind: 'Praktikum', organization: 'Beispiel Beratung', role: 'Consulting Praktikant', startMonth: null, endMonth: null, current: false, keywords: [], ...o });
const ev = (o = {}) => ({ id: 1, title: 'Case Study Abend', category: 'Consulting', ...o });

test('AC-4: ein leeres Profil erfüllt nichts, nächster Schritt ist der erste offene Baustein', () => {
  const s = goalStand(goal({ field: '' }), prof(), []);
  assert.equal(s.done, 0);
  assert.equal(s.stage, 1);
  assert.equal(s.stageName, 'Deckblatt-Autor');
  assert.deepEqual(s.next, { id: 'field', label: 'Bereich festlegen', to: 'goals' });
});

test('AC-3: Stufe folgt aus der Zahl erfüllter Bausteine', () => {
  const full = prof({ study, experience: [station()], skills: [{ name: 'Consulting Basics', level: 1 }, { name: 'Strategieberatung', level: 2 }] });
  const stages = [];
  const savedList = [ev()];
  // 5 erfüllt
  const all = goalStand(goal(), full, savedList);
  assert.equal(all.done, 5);
  assert.equal(all.stage, 4);
  assert.equal(all.next, null);
  // 1 bis 2 erfüllt: Bereich + Studium
  const two = goalStand(goal(), prof({ study }), []);
  assert.equal(two.done, 2);
  assert.equal(two.stage, 2);
  // 3 bis 4 erfüllt
  const three = goalStand(goal(), prof({ study, experience: [station()] }), []);
  assert.equal(three.done, 3);
  assert.equal(three.stage, 3);
  const four = goalStand(goal(), full, []);
  assert.equal(four.done, 4);
  assert.equal(four.stage, 3);
  stages.push(all.stage, two.stage, three.stage, four.stage);
  assert.deepEqual(stages, [4, 2, 3, 3]);
  assert.equal(STAGES.length, 4);
});

test('AC-2: ohne Bereich höchstens Stufe 2, nächster Schritt ist "Bereich festlegen"', () => {
  const p = prof({ study, experience: [station()], skills: [{ name: 'Excel', level: 1 }] });
  const s = goalStand(goal({ field: '', kind: 'Sonstiges' }), p, [ev()]);
  assert.ok(s.done >= 3);
  assert.equal(s.stage, 2);
  assert.equal(s.next.id, 'field');
});

test('AC-5: "im Bereich" erkennt Synonyme und Wortstämme wie die Event-Passung', () => {
  const p = prof({ skills: [{ name: 'Unternehmensberatung', level: 1 }], experience: [station({ role: 'Werkstudent', organization: 'Muster AG', keywords: ['Beratung'] })] });
  const s = goalStand(goal({ field: 'Consulting' }), p, []);
  const met = Object.fromEntries(s.blocks.map((b) => [b.id, b.met]));
  assert.equal(met.station, true);
  assert.equal(met.skills2, false); // nur eine Fähigkeit passt
  assert.equal(goalStand(goal({ field: 'Consulting' }), prof({ skills: [{ name: 'Unternehmensberatung' }, { name: 'Strategieberatung' }] }), []).blocks.find((b) => b.id === 'skills2').met, true);
});

test('Gemerkte Events zählen nur im Bereich; Kategorie-Bausteine; Sprachen; Ehrenamt', () => {
  const s = goalStand(goal({ kind: 'Netzwerk aufbauen' }), prof(), [ev({ id: 1 }), ev({ id: 2, title: 'Yoga', category: 'Sonstiges' })]);
  const m = Object.fromEntries(s.blocks.map((b) => [b.id, b.met]));
  assert.equal(m.event1, true);
  assert.equal(m.event3, false);
  const g = goalStand(goal({ kind: 'Gründen', field: 'Start-up' }), prof({ experience: [station({ kind: 'Projekt' })] }), [{ id: 5, title: 'Pitch Night', category: 'Start-up & Venture Capital' }]);
  const gm = Object.fromEntries(g.blocks.map((b) => [b.id, b.met]));
  assert.equal(gm.community, true);
  assert.equal(gm.startupEvent, true);
  const b = goalStand(goal({ kind: 'Berufseinstieg' }), prof({ languages: [{ name: 'Englisch', level: 'B1' }] }), []);
  assert.equal(b.blocks.find((x) => x.id === 'language').met, false);
  assert.equal(goalStand(goal({ kind: 'Berufseinstieg' }), prof({ languages: [{ name: 'Deutsch', level: 'Muttersprache' }] }), []).blocks.find((x) => x.id === 'language').met, true);
});

test('Jede Zielart hat fünf Bausteine, Bereich und Studium zuerst, keine doppelten Nummern', () => {
  for (const [kind, blocks] of Object.entries(BLOCKS)) {
    assert.equal(blocks.length, 5, kind);
    assert.deepEqual(blocks.slice(0, 2).map((b) => b.id), ['field', 'study'], kind);
    assert.equal(new Set(blocks.map((b) => b.id)).size, 5, kind);
  }
});

test('AC-14: kaputte und fehlende Angaben werfen nicht', () => {
  assert.doesNotThrow(() => goalStand(undefined, undefined, undefined));
  assert.doesNotThrow(() => goalStand({ kind: 'Unbekannt' }, { skills: null, experience: [null] }, 'x'));
  assert.equal(goalStand({ kind: 'Unbekannt', field: 'X' }, {}, null).total, 5);
  assert.deepEqual(goalStands(prof(), []), []);
  assert.equal(goalStands(prof({ goals: [goal(), goal({ kind: 'Gründen' })] }), []).length, 2);
});

test('AC-13: drei Ziele, 30 Fähigkeiten, 15 Stationen, 200 gemerkte Events rechnen unter 50 ms', () => {
  const skills = Array.from({ length: 30 }, (_, i) => ({ name: `Fähigkeit ${i} Consulting`, level: 1 }));
  const experience = Array.from({ length: 15 }, (_, i) => station({ organization: `Firma ${i}`, keywords: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] }));
  const saved = Array.from({ length: 200 }, (_, i) => ev({ id: i + 1, title: `Event ${i} ${'x'.repeat(150)}` }));
  const p = prof({ skills, experience, study, goals: [goal(), goal({ kind: 'Berufseinstieg' }), goal({ kind: 'Netzwerk aufbauen' })] });
  const t = performance.now();
  goalStands(p, saved);
  assert.ok(performance.now() - t < 50, `${performance.now() - t} ms`);
});
