import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completion, summarizeInterests, summarizeList, summarizeWhere } from '../src/lib/profile/summary.js';
import { emptyProfile } from '../src/lib/matching/profile.js';

test('Leeres Profil: keine Zusammenfassung, 0 von 8', () => {
  const p = emptyProfile();
  assert.equal(summarizeInterests(p), '');
  assert.equal(summarizeWhere(p), '');
  assert.equal(summarizeList('study', p.study), '');
  assert.deepEqual(completion(p, false), { done: 0, total: 8 });
});

test('Zusammenfassungen sind kurz und zählen den Rest', () => {
  const p = { ...emptyProfile(), categories: ['Consulting', 'Legal'], keywords: ['case', 'm&a', 'pe'], cities: { primary: 'München', secondary: 'Köln' }, horizonDays: 90 };
  assert.equal(summarizeInterests(p), 'Consulting, Legal, case +2');
  assert.equal(summarizeWhere(p), 'München / Köln · online okay · 90 Tage');
  assert.equal(summarizeList('study', [{ degree: 'Master', subject: 'Informatik' }, { subject: 'BWL' }]), 'Master Informatik +1');
  assert.equal(summarizeList('skills', [{ name: 'SQL' }, { name: 'Excel' }]), 'SQL, Excel');
  assert.equal(summarizeList('goals', [{ kind: 'Gründen', field: '' }]), 'Gründen');
});

test('Fortschritt zählt ausgefüllte Bereiche inklusive Arbeitsstil', () => {
  const p = { ...emptyProfile(), categories: ['Legal'], skills: [{ name: 'SQL', level: 1 }] };
  assert.deepEqual(completion(p, true), { done: 3, total: 8 });
});
