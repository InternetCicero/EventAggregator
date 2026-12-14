// Verknüpfte Schritte (Spec 2026-12-14-teilnahme-xp)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tickLinkedSteps, linkStep } from '../src/lib/profile/linkedSteps.js';
import { cleanSteps, emptyProfile, sanitizeProfile } from '../src/lib/matching/profile.js';
import { rankEvents } from '../src/lib/matching/index.js';

const profileWith = (steps) => ({ ...emptyProfile(), keywords: ['x'], goals: [{ kind: 'Netzwerk aufbauen', field: '', horizon: null, note: '', steps }] });

test('cleanSteps behält eventId nur als positive ganze Zahl', () => {
  const out = cleanSteps([
    { text: 'a', eventId: 5 },
    { text: 'b', eventId: -1 },
    { text: 'c', eventId: '7' },
    { text: 'd', eventId: 1.5 },
    { text: 'e', eventId: 1e12 },
  ]);
  assert.deepEqual(out.map((s) => s.eventId), [5, undefined, undefined, undefined, undefined]);
  assert.ok(!('eventId' in out[1]));
});

test('sanitizeProfile lässt eventId durch, Unbekanntes nicht', () => {
  const p = sanitizeProfile(profileWith([{ text: 'a', done: false, eventId: 9, evil: 1 }]));
  assert.deepEqual(p.goals[0].steps, [{ text: 'a', done: false, eventId: 9 }]);
});

test('tickLinkedSteps hakt nur offene Schritte des Events ab und verändert das Original nicht', () => {
  const p = profileWith([{ text: 'a', done: false, eventId: 3 }, { text: 'b', done: false, eventId: 4 }, { text: 'c', done: true, eventId: 3 }]);
  const { profile, changed } = tickLinkedSteps(p, 3);
  assert.equal(changed, 1);
  assert.deepEqual(profile.goals[0].steps.map((s) => s.done), [true, false, true]);
  assert.equal(p.goals[0].steps[0].done, false);
  assert.equal(tickLinkedSteps(p, 99).profile, p);
});

test('linkStep verknüpft und löst', () => {
  const g = profileWith([{ text: 'a', done: false }]).goals[0];
  const linked = linkStep(g, 0, 12);
  assert.equal(linked.steps[0].eventId, 12);
  assert.ok(!('eventId' in linkStep(linked, 0, null).steps[0]));
});

test('Event mit offenem verknüpften Schritt rutscht nach oben, erledigter nicht', () => {
  const today = '2026-12-14';
  const mk = (id) => ({ id, title: 'E', category: 'Sonstiges', format: 'onsite', location: 'Berlin', start_date: '2026-12-20T18:00', tags: [], source: `S${id}` });
  const events = [mk(1), mk(2)];
  const open = rankEvents(events, profileWith([{ text: 'a', done: false, eventId: 2 }]), { today });
  assert.equal([...open.top, ...open.maybe][0].item.id, 2);
  assert.ok([...open.top, ...open.maybe][0].reasons.includes('gehört zu einem deiner Schritte'));
  const done = rankEvents(events, profileWith([{ text: 'a', done: true, eventId: 2 }]), { today });
  assert.ok(![...done.top, ...done.maybe].some((r) => r.reasons.includes('gehört zu einem deiner Schritte')));
});
