import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PEEK_HEIGHT, boundsOf, insetsFor, nearestSnap, snapAfterDrag, snapHeights, stepSnap } from '../src/lib/geo/drawer.js';

test('Rastpunkte: eingeklappt, halb, voll bleiben geordnet (AC-6)', () => {
  for (const h of [500, 640, 812, 1000]) {
    const s = snapHeights(h);
    assert.equal(s.peek, PEEK_HEIGHT);
    assert.ok(s.peek < s.half && s.half < s.full, `Höhe ${h}`);
    assert.ok(s.full <= h - 60, 'oben bleibt Platz für die Suche');
  }
});

test('nearestSnap und stepSnap', () => {
  const s = snapHeights(800);
  assert.equal(nearestSnap(100, s), 'peek');
  assert.equal(nearestSnap(s.half + 10, s), 'half');
  assert.equal(nearestSnap(5000, s), 'full');
  assert.equal(stepSnap('peek', 1), 'half');
  assert.equal(stepSnap('half', 1), 'full');
  assert.equal(stepSnap('full', 1), 'full');
  assert.equal(stepSnap('peek', -1), 'peek');
  assert.equal(stepSnap('full', -1), 'half');
});

test('Wischen: langsam zum nächsten Rastpunkt, schnelles Wischen eine Stufe weiter', () => {
  const s = snapHeights(800);
  assert.equal(snapAfterDrag(s.peek, s.half - s.peek, 0.1, s), 'half');
  assert.equal(snapAfterDrag(s.half, 10, 0.1, s), 'half');
  assert.equal(snapAfterDrag(s.half, 20, 0.9, s), 'full');
  assert.equal(snapAfterDrag(s.half, -20, -0.9, s), 'peek');
});

test('Kartenrand: Desktop lässt rechts Platz für das Panel, Handy unten für die Schublade', () => {
  const d = insetsFor({ desktop: true });
  assert.ok(d.right > 300 && d.bottom < 100);
  const m = insetsFor({ desktop: false, sheetHeight: 400 });
  assert.equal(m.bottom, 416);
  assert.ok(m.right < 100);
});

test('boundsOf', () => {
  assert.equal(boundsOf([]), null);
  assert.deepEqual(boundsOf([{ lat: 1, lon: 5 }, { lat: 3, lon: 2 }]), [[1, 2], [3, 5]]);
});
