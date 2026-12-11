// Profil v2: neue Felder, Grenzen, Migration von v1 (Spec 2026-12-11-profil-v2, AC-1, AC-7)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, LIMITS, emptyProfile, sanitizeProfile, loadProfile, saveProfile } from '../src/lib/matching/profile.js';
import { rankEvents } from '../src/lib/matching/index.js';

const memory = (initial = {}) => {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => (data[k] = String(v)), removeItem: (k) => delete data[k] };
};

const V1 = {
  version: 1,
  categories: ['Consulting'],
  excludedCategories: ['Hackathon'],
  keywords: ['case'],
  cities: { primary: 'Wien', secondary: '' },
  acceptOnline: true,
  formats: ['onsite'],
  horizonDays: 90,
  style: null,
  updatedAt: '2026-11-01',
};

test('v1 aus dem Speicher wird ohne Verlust zu v2', () => {
  const p = loadProfile(memory({ [STORAGE_KEY]: JSON.stringify(V1) }));
  assert.equal(p.version, 2);
  for (const k of ['categories', 'excludedCategories', 'keywords', 'cities', 'acceptOnline', 'formats', 'horizonDays', 'updatedAt']) assert.deepEqual(p[k], V1[k], k);
  for (const k of ['study', 'experience', 'skills', 'languages', 'goals']) assert.deepEqual(p[k], [], k);
  assert.equal(p.cvImport, null);
});

test('v1 und migriertes v2 ergeben dieselbe Rangfolge', () => {
  const events = [
    { id: 1, title: 'Case Night', category: 'Consulting', location: 'Wien', format: 'onsite', start_date: '2026-12-20', tags: [] },
    { id: 2, title: 'Pitch', category: 'Networking', location: 'Wien', format: 'onsite', start_date: '2026-12-21', tags: ['case'] },
    { id: 3, title: 'Online Talk', category: 'Consulting', location: '', format: 'online', start_date: '2026-12-22', tags: [] },
  ];
  const today = '2026-12-11';
  const fromV1 = rankEvents(events, sanitizeProfile(V1), { today });
  const fromV2 = rankEvents(events, loadProfile(memory({ [STORAGE_KEY]: JSON.stringify(V1) })), { today });
  assert.deepEqual(JSON.stringify(fromV2), JSON.stringify(fromV1));
  assert.ok(fromV1.top.length + fromV1.maybe.length >= 2, 'Test braucht echte Treffer');
});

test('neue Felder werden bereinigt: Auswahllisten, Jahre, Monate, Texte', () => {
  const p = sanitizeProfile({
    study: [{ degree: 'Bachelor', subject: '  BWL ', university: 'TU Dresden', startYear: 2023, endYear: '2026', current: true }, { degree: 'Fake', subject: 'Jura', startYear: 1900 }],
    experience: [{ kind: 'Praktikum', organization: 'X GmbH', role: 'Analyst', startMonth: '2025-03', endMonth: '2025-13', keywords: ['Excel', 'excel', 'SQL'] }],
    skills: [{ name: 'Python', level: 3 }, { name: 'python', level: 1 }, { name: 'SQL', level: 7 }],
    languages: [{ name: 'Englisch', level: 'C1' }, { name: 'Spanisch', level: 'fließend' }],
    goals: [{ kind: 'Praktikum finden', field: 'Consulting', horizon: 'dieses Jahr', note: 'x'.repeat(500) }, { kind: 'Weltherrschaft' }],
    cvImport: { method: 'pdf', importedAt: '2026-12-11T10:00:00Z', text: 'Max Mustermann' },
    fremd: 'weg',
  });
  assert.deepEqual(p.study[0], { degree: 'Bachelor', subject: 'BWL', university: 'TU Dresden', startYear: 2023, endYear: 2026, current: true });
  assert.deepEqual(p.study[1], { degree: null, subject: 'Jura', university: '', startYear: null, endYear: null, current: false });
  assert.equal(p.experience[0].startMonth, '2025-03');
  assert.equal(p.experience[0].endMonth, null);
  assert.deepEqual(p.experience[0].keywords, ['Excel', 'SQL']);
  assert.deepEqual(p.skills, [{ name: 'Python', level: 3 }, { name: 'SQL', level: null }]);
  assert.deepEqual(p.languages, [{ name: 'Englisch', level: 'C1' }, { name: 'Spanisch', level: null }]);
  assert.equal(p.goals.length, 1);
  assert.equal(p.goals[0].note.length, LIMITS.goalNote);
  assert.deepEqual(p.cvImport, { method: 'pdf', importedAt: '2026-12-11' });
  assert.equal('fremd' in p, false);
});

test('Obergrenzen je Liste und leere oder fremde Einträge', () => {
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const p = sanitizeProfile({
    study: many(9, (i) => ({ subject: `Fach ${i}` })),
    experience: [null, 'x', [], { kind: 'Praktikum' }, ...many(20, (i) => ({ organization: `Firma ${i}` }))],
    skills: many(50, (i) => ({ name: `S${i}` })),
    languages: many(12, (i) => ({ name: `L${i}` })),
    goals: many(6, () => ({ kind: 'Sonstiges', field: 'x' })).map((g, i) => ({ ...g, field: `F${i}` })),
  });
  assert.equal(p.study.length, LIMITS.study);
  assert.equal(p.experience.length, LIMITS.experience);
  assert.equal(p.experience[0].organization, 'Firma 0');
  assert.equal(p.skills.length, LIMITS.skills);
  assert.equal(p.languages.length, LIMITS.languages);
  assert.equal(p.goals.length, LIMITS.goals);
});

test('gefährliche Schlüssel aus eingefügtem JSON richten nichts an', () => {
  const p = sanitizeProfile(JSON.parse('{"__proto__":{"polluted":1},"skills":[{"name":"SQL","__proto__":{"x":1}}]}'));
  assert.equal({}.polluted, undefined);
  assert.deepEqual(p.skills, [{ name: 'SQL', level: null }]);
});

test('gespeichertes v2 lädt wieder identisch, unbekannte Version ergibt leeres Profil', () => {
  const s = memory();
  const stored = saveProfile(s, { ...emptyProfile(), skills: [{ name: 'Figma', level: 2 }] }, { today: '2026-12-11' });
  assert.deepEqual(loadProfile(s), stored);
  assert.deepEqual(loadProfile(memory({ [STORAGE_KEY]: JSON.stringify({ version: 3, keywords: ['x'] }) })), emptyProfile());
});
