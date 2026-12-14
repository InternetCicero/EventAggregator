// Job-Passung (Spec 2026-12-14-job-passung)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankJobs } from '../src/lib/matching/index.js';
import { emptyProfile } from '../src/lib/matching/profile.js';

const TODAY = '2026-12-14';
let id = 1;
const job = (o = {}) => ({ id: id++, title: 'Stelle', description: '', job_type: 'praktikum', degree_level: 'egal', location: 'Berlin', work_mode: 'onsite', languages: 'de', deadline: null, company_name: `Firma ${id}`, ...o });
const profile = (o = {}) => ({ ...emptyProfile(), cities: { primary: 'Berlin', secondary: '' }, goals: [{ kind: 'Praktikum finden', field: 'Data' }], study: [{ degree: 'Master', subject: 'Statistik', current: true }], skills: [{ name: 'Python', level: 2 }], languages: [{ name: 'Deutsch', level: 'Muttersprache' }, { name: 'Englisch', level: 'B2' }], ...o });
const scored = (jobs, p, signals = null) => {
  const r = rankJobs(jobs, p, { today: TODAY, signals });
  return [...r.top, ...r.maybe];
};

test('Stellenart passend zum Ziel liegt vor einer unpassenden', () => {
  const a = job({ title: 'Python Praktikum', job_type: 'praktikum' });
  const b = job({ title: 'Python Traineeprogramm', job_type: 'trainee' });
  const r = scored([b, a], profile());
  assert.equal(r[0].item.id, a.id);
  assert.ok(r[0].reasons.some((x) => x.includes('Praktikum')));
});

test('Abschluss, Sprache und Ort fließen ein, mit Begründung', () => {
  const fit = job({ title: 'Data Praktikum', degree_level: 'master', languages: 'de,en', location: 'Berlin' });
  const miss = job({ title: 'Data Praktikum', degree_level: 'bachelor', languages: 'fr', location: 'Hamburg', work_mode: 'onsite' });
  const r = scored([miss, fit], profile());
  assert.equal(r[0].item.id, fit.id);
  const reasons = r[0].reasons.join(' | ');
  assert.match(reasons, /Berlin|Master|Sprache/);
});

test('Fähigkeit und Studienfach im Titel zählen stärker als in der Beschreibung', () => {
  const title = job({ title: 'Python Praktikum' });
  const desc = job({ title: 'Praktikum', description: 'Wir nutzen Python täglich.' });
  const r = scored([desc, title], profile());
  assert.equal(r[0].item.id, title.id);
  assert.ok(r[0].score >= r[1].score);
});

test('abgelaufene Frist wird ausgeschlossen; ohne aktives Profil bleibt alles leer', () => {
  const old = job({ title: 'Python Praktikum', deadline: '2026-12-01' });
  const open = job({ title: 'Python Praktikum', deadline: '2026-12-31' });
  assert.deepEqual(scored([old, open], profile()).map((r) => r.item.id), [open.id]);
  assert.deepEqual(rankJobs([open], emptyProfile(), { today: TODAY }).top, []);
});

test('Erfahrungssignal ist ein gedeckelter Aufschlag und kostet ohne Erfahrung nichts', () => {
  const j = job({ title: 'Data Praktikum', description: 'Analyse mit Python' });
  const base = scored([j], profile())[0];
  const none = scored([j], profile(), { level: 1, doneProjects: [], recommendations: 0 })[0];
  assert.equal(none.score, base.score, 'ohne Erfahrung unverändert');
  const strong = scored([j], profile(), { level: 5, doneProjects: [{ category: 'Data', skills: ['Python'] }, { category: 'Data', skills: [] }, { category: 'Data', skills: [] }], recommendations: 4 })[0];
  assert.ok(strong.score > base.score);
  assert.ok(strong.score - base.score <= 10, 'höchstens 10 Punkte Aufschlag');
  assert.ok(strong.score <= 100);
  assert.ok(strong.reasons.some((r) => /abgeschlossene/.test(r)));
});

test('ein Signal ohne passende Projekte ändert nichts', () => {
  const j = job({ title: 'Marketing Werkstudent', job_type: 'werkstudent' });
  const p = profile({ goals: [{ kind: 'Werkstudentenstelle', field: 'Marketing' }] });
  const a = scored([j], p)[0];
  const b = scored([j], p, { level: 9, doneProjects: [{ category: 'Tech', skills: ['Rust'] }], recommendations: 5 })[0];
  assert.equal(a.score, b.score);
});

test('500 Stellen werden in unter 150 ms bewertet (CI-Läufer sind langsamer als lokal, hier ~10 ms)', () => {
  const jobs = Array.from({ length: 500 }, (_, i) => job({ title: `Praktikum ${i} Python`, description: 'Daten Analyse '.repeat(40), company_name: `F${i % 40}` }));
  const t0 = performance.now();
  scored(jobs, profile());
  const ms = performance.now() - t0;
  assert.ok(ms < 150, `${ms.toFixed(1)} ms`);
});
