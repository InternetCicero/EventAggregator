// Fortschritt je Ziel und Schritte im Profil (Spec 2026-12-14-ziele-level, AC-2, AC-8, AC-11, AC-13, AC-14)
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProfile, sanitizeProfile, cleanSteps, LIMITS } from '../src/lib/matching/profile.js';
import { goalProgress, goalsProgress, STAGES } from '../src/lib/profile/goalProgress.js';

const steps = (...flags) => flags.map((done, i) => ({ text: `Schritt ${i + 1}`, done }));
const goal = (s) => ({ kind: 'Praktikum finden', field: 'Consulting', horizon: null, note: '', steps: s });

test('AC-2: Stufe folgt dem Anteil abgehakter Schritte', () => {
  assert.equal(goalProgress(goal(undefined)).stage, null);
  assert.equal(goalProgress(goal([])).stageName, null);
  assert.equal(goalProgress(goal(steps(false, false, false, false))).stageName, 'Deckblatt-Autor');
  assert.equal(goalProgress(goal(steps(true, false, false, false))).stageName, 'Folienschmied'); // 25 %
  assert.equal(goalProgress(goal(steps(true, true, false, false))).stageName, 'Storyline-Stratege'); // 50 %
  assert.equal(goalProgress(goal(steps(true, true, true, false))).stageName, 'Storyline-Stratege');
  assert.equal(goalProgress(goal(steps(true, true, true))).stageName, 'Dirigent der Decks');
  // weniger als 3 Schritte: höchstens Stufe 3
  assert.equal(goalProgress(goal(steps(true))).stage, 3);
  assert.equal(goalProgress(goal(steps(true, true))).stage, 3);
  assert.deepEqual(STAGES, ['Deckblatt-Autor', 'Folienschmied', 'Storyline-Stratege', 'Dirigent der Decks']);
});

test('AC-3: nächster Schritt ist der erste offene; kein Rückfall', () => {
  const p = goalProgress(goal(steps(true, false, true, false)));
  assert.deepEqual(p.next, { index: 1, text: 'Schritt 2' });
  assert.equal(p.done, 2);
  assert.equal(p.total, 4);
  assert.equal(goalProgress(goal(steps(true, true, true))).next, null);
});

test('AC-8: Bereinigung lässt nur text und done zu, kürzt, entdoppelt und begrenzt', () => {
  const clean = cleanSteps([
    { text: '  Fallstudien   üben ', done: true, extra: 'x', __proto__: { a: 1 } },
    { text: 'fallstudien üben', done: false }, // doppelt
    { text: '', done: true },
    { text: 5 },
    null,
    'x',
    { text: 'a'.repeat(300), done: 'ja' },
  ]);
  assert.deepEqual(clean[0], { text: 'Fallstudien üben', done: true });
  assert.equal(clean.length, 2);
  assert.equal(clean[1].text.length, LIMITS.stepText);
  assert.equal(clean[1].done, false); // nur echtes true zählt
  assert.deepEqual(Object.keys(clean[0]).sort(), ['done', 'text']);
  assert.equal(cleanSteps(Array.from({ length: 20 }, (_, i) => ({ text: `s${i}` }))).length, LIMITS.goalSteps);
  assert.deepEqual(cleanSteps('x'), []);
});

test('AC-11: alte Profile ohne Schritte bleiben unverändert; Schritte überstehen die Bereinigung', () => {
  const old = sanitizeProfile({ version: 2, goals: [{ kind: 'Praktikum finden', field: 'Consulting', horizon: null, note: '' }] });
  assert.deepEqual(old.goals, [{ kind: 'Praktikum finden', field: 'Consulting', horizon: null, note: '' }]);
  const withSteps = sanitizeProfile({ version: 2, goals: [goal(steps(true, false))] });
  assert.deepEqual(withSteps.goals[0].steps, steps(true, false));
  assert.deepEqual(sanitizeProfile(withSteps), withSteps); // erneute Bereinigung ändert nichts
  assert.deepEqual(goalsProgress(emptyProfile()), []);
});

test('AC-11: kaputte Eingaben werfen nicht', () => {
  assert.doesNotThrow(() => goalProgress(undefined));
  assert.doesNotThrow(() => goalProgress({ steps: [null, 1, { text: 5 }] }));
  assert.equal(goalProgress({ steps: 'x' }).total, 0);
  assert.deepEqual(goalsProgress(undefined), []);
});

test('AC-13: drei Ziele mit je 8 Schritten rechnen unter 50 ms', () => {
  const p = { goals: [goal(steps(...Array(8).fill(true))), goal(steps(...Array(8).fill(false))), goal(steps(true, false, true, false, true, false, true, false))] };
  const t = performance.now();
  for (let i = 0; i < 100; i++) goalsProgress(p);
  assert.ok(performance.now() - t < 50);
});

import { GOAL_IDEAS, ideasFor } from '../src/lib/profile/goalIdeas.js';
import { GOAL_KINDS } from '../src/lib/matching/profile.js';

test('AC-15: je Zielart drei Ideen, passend lang, ohne Doppelte; unbekannte Art fällt auf "Sonstiges"', () => {
  for (const kind of GOAL_KINDS) {
    const ideas = GOAL_IDEAS[kind];
    assert.equal(ideas?.length, 3, kind);
    assert.equal(new Set(ideas).size, 3, kind);
    for (const t of ideas) assert.ok(t.length > 0 && t.length <= LIMITS.stepText, t);
  }
  assert.deepEqual(ideasFor('Unbekannt'), GOAL_IDEAS.Sonstiges);
  assert.deepEqual(ideasFor(undefined), GOAL_IDEAS.Sonstiges);
});
