// Profil-Bezug in der Empfehlung (Spec 2026-12-11-profil-v2, Abschnitt 7)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankEvents } from '../src/lib/matching/index.js';
import { emptyProfile } from '../src/lib/matching/profile.js';

const TODAY = '2026-12-14';
let id = 1;
const ev = (o = {}) => ({ id: id++, title: 'Event', description: '', category: 'Sonstiges', format: 'onsite', location: 'Berlin', start_date: '2026-12-20T18:00', end_date: null, tags: [], source: 'Q', ...o });
const base = () => ({ ...emptyProfile(), categories: ['Consulting'], keywords: ['case'], cities: { primary: 'Berlin', secondary: '' } });
const order = (events, p) => [...rankEvents(events, p, { today: TODAY }).top, ...rankEvents(events, p, { today: TODAY }).maybe].map((r) => r.item.id);

const events = () => [
  ev({ title: 'Consulting Case Night', category: 'Consulting', tags: ['case'], source: 'A' }),
  ev({ title: 'Workshop', category: 'Consulting', description: 'case', source: 'B' }),
  ev({ title: 'Berlin Meetup', category: 'Sonstiges', source: 'C' }),
];

test('v1-Profil ohne neue Felder: Teilbewertung entfällt, Ergebnis unverändert', () => {
  const evs = events();
  const v1 = base();
  const withEmptyV2 = { ...base(), skills: [], goals: [], study: [], experience: [], languages: [] };
  const a = rankEvents(evs, v1, { today: TODAY });
  const b = rankEvents(evs, withEmptyV2, { today: TODAY });
  assert.deepEqual([...a.top, ...a.maybe].map((r) => [r.item.id, r.score]), [...b.top, ...b.maybe].map((r) => [r.item.id, r.score]));
});

test('Fähigkeit im Tag hebt ein Event und liefert eine Begründung', () => {
  const evs = [ev({ title: 'Daten Abend', tags: ['Python'], category: 'Consulting', source: 'A' }), ev({ title: 'Anderes', category: 'Consulting', source: 'B' })];
  const r = rankEvents(evs, { ...base(), skills: [{ name: 'Python', level: 2 }] }, { today: TODAY });
  const all = [...r.top, ...r.maybe];
  assert.equal(all[0].item.title, 'Daten Abend');
  assert.ok(all[0].reasons.includes('passt zu deiner Fähigkeit „Python“'));
  assert.ok(all[0].score > all[1].score);
});

test('Ziel-Bereich passt auf die Kategorie; Begründung nennt das Ziel', () => {
  const evs = [ev({ category: 'Legal', title: 'Recht heute', source: 'A' })];
  const p = { ...emptyProfile(), cities: { primary: 'Berlin', secondary: '' }, goals: [{ kind: 'Praktikum finden', field: 'Legal', horizon: null, note: '' }] };
  const [first] = rankEvents(evs, p, { today: TODAY }).top.concat(rankEvents(evs, p, { today: TODAY }).maybe);
  assert.ok(first.reasons.includes('passt zu deinem Ziel: Praktikum finden in Legal'));
});

test('Beschreibung zählt schwächer als Titel; ganze Wörter (R trifft nicht Research)', () => {
  const p = { ...base(), skills: [{ name: 'R', level: 1 }] };
  const evs = [ev({ title: 'Research Day', source: 'A' })];
  const r = rankEvents(evs, p, { today: TODAY });
  assert.ok(![...r.top, ...r.maybe].some((x) => x.reasons.some((t) => t.includes('Fähigkeit'))));
  const weak = rankEvents([ev({ description: 'mit Python', source: 'A' })], { ...base(), skills: [{ name: 'Python', level: 1 }] }, { today: TODAY });
  const strong = rankEvents([ev({ title: 'Python', source: 'A' })], { ...base(), skills: [{ name: 'Python', level: 1 }] }, { today: TODAY });
  const sc = (x) => [...x.top, ...x.maybe][0]?.score ?? 0;
  assert.ok(sc(strong) > sc(weak));
});

test('CV-Import allein reicht: Fähigkeiten, Studienfach und Erfahrungs-Schlagworte machen das Profil aktiv', () => {
  const only = (o) => ({ ...emptyProfile(), ...o });
  const hit = (p) => [...rankEvents([ev({ tags: ['Python', 'Wirtschaftsinformatik', 'M365'] })], p, { today: TODAY }).top, ...rankEvents([ev({ tags: ['Python', 'Wirtschaftsinformatik', 'M365'] })], p, { today: TODAY }).maybe];
  assert.equal(hit(only({ skills: [{ name: 'Python', level: 1 }] })).length, 1);
  assert.equal(hit(only({ study: [{ degree: 'Bachelor', subject: 'Wirtschaftsinformatik', university: '', startYear: null, endYear: null, current: false }] })).length, 1);
  const exp = hit(only({ experience: [{ kind: null, organization: 'X', role: 'Y', startMonth: null, endMonth: null, current: false, keywords: ['M365'] }] }));
  assert.ok(exp[0].reasons.includes('passt zu deiner Erfahrung: M365'));
  // Sprachen allein enthalten nichts, wonach sich suchen ließe
  assert.deepEqual(rankEvents([ev({ tags: ['Englisch'] })], only({ languages: [{ name: 'Englisch', level: 'C1' }] }), { today: TODAY }), { top: [], maybe: [], otherCount: 0 });
});
