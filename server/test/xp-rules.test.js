process.env.EVENTS_DB_PATH = ':memory:';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { levelFor, thresholdOf, XP } = require('../src/xp/rules');

test('Level-Grenzen laut Tabelle', () => {
  const cases = [[0, 1], [24, 1], [25, 2], [74, 2], [75, 3], [149, 3], [150, 4], [250, 5], [400, 6], [600, 7], [900, 8], [1300, 9], [1800, 10], [2399, 10], [2400, 11], [3000, 12]];
  for (const [xp, level] of cases) assert.equal(levelFor(xp).level, level, `${xp} XP`);
});

test('Level: Fortschritt im Level, Müll wird zu 0', () => {
  const l = levelFor(40);
  assert.deepEqual([l.from, l.to, l.intoLevel, l.span], [25, 75, 15, 50]);
  for (const bad of [-5, NaN, undefined, 'x', null]) assert.equal(levelFor(bad).level, 1);
  assert.equal(thresholdOf(11), 2400);
});

test('XP-Tabelle: eigene Angabe 10, mit Nachweis 15, bestätigt 25', () => {
  assert.equal(XP.attend, 10);
  assert.equal(XP.attend + XP.attend_proof, 15);
  assert.equal(XP.attend + XP.attend_proof + XP.attend_confirmed, 25);
});
