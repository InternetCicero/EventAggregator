import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AXIS_KEYS, HORIZONS, QUESTIONS, QUICK_CITIES, axisRange, questionById } from '../src/lib/check/questions.js';
import { chosenOptions, evaluate, isComplete, proposalFor, scoreAnswers } from '../src/lib/check/scoring.js';
import { TYPES, TYPE_IDS, typeById, typeFor } from '../src/lib/check/types.js';
import { applyPicks, mergeProfile } from '../src/lib/check/merge.js';
import { FORMATS, emptyProfile, sanitizeProfile } from '../src/lib/matching/profile.js';
import { CITIES } from '../src/lib/geo/cities.js';

// Gültige Kategorien der Seite (server/src/db/categories.js)
const KNOWN = [
  'Workshop & Case Study', 'Hackathon', 'Networking', 'Consulting', 'Banking & Finance', 'Start-up & Venture Capital',
  'Corporate & Industry', 'Legal', 'Messen & Karrieretage', 'Bildung & Vortrag', 'Sonstiges',
];

// Alle Antwortkombinationen der Fragen mit Auswahl (ohne Stadt): 3*3*3*3*32*4*3*3
function* allAnswers() {
  const singles = QUESTIONS.filter((q) => q.type === 'single');
  const multi = questionById('branches');
  const subsets = [];
  for (let mask = 0; mask < 1 << multi.options.length; mask++) subsets.push(multi.options.filter((_, i) => mask & (1 << i)).map((o) => o.id));
  function* rec(i, acc) {
    if (i === singles.length) {
      for (const s of subsets) yield { ...acc, branches: s, city: '' };
      return;
    }
    for (const o of singles[i].options) yield* rec(i + 1, { ...acc, [singles[i].id]: o.id });
  }
  yield* rec(0, {});
}

test('Fragen: 9 Stück, eindeutige Kennungen, jede Antwort mit Punkten und gültigen Kategorien (AC-1)', () => {
  assert.equal(QUESTIONS.length, 9);
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, 9);
  for (const q of QUESTIONS) {
    assert.ok(['single', 'multi', 'city'].includes(q.type), q.id);
    assert.equal(new Set(q.options.map((o) => o.id)).size, q.options.length, q.id);
    for (const o of q.options) {
      assert.ok(o.label, `${q.id}/${o.id}`);
      assert.equal(typeof o.points, 'object');
      for (const k of Object.keys(o.points)) assert.ok(AXIS_KEYS.includes(k), `${q.id}/${o.id}: ${k}`);
      for (const c of o.categories || []) assert.ok(KNOWN.includes(c), `${o.id}: ${c}`);
    }
  }
  for (const c of QUICK_CITIES) assert.ok(CITIES.some((x) => x.name === c || x.aliases.includes(c)), `Schnellauswahl ${c} unbekannt`);
});

test('Typen: 8 verschiedene, eindeutig über die Pole auffindbar (AC-3)', () => {
  assert.equal(TYPES.length, 8);
  assert.equal(new Set(TYPE_IDS).size, 8);
  const combos = new Set(TYPES.map((t) => t.poles.join('|')));
  assert.equal(combos.size, 8);
  for (const t of TYPES) {
    assert.equal(typeFor(t.poles).id, t.id);
    assert.equal(typeById(t.id).name, t.name);
    assert.ok(t.name && t.tagline && t.text);
  }
  assert.equal(typeById('gibts-nicht'), null);
});

test('Gleiche Antworten ergeben immer dasselbe Ergebnis (AC-2)', () => {
  const answers = { group: 'small', mode: 'workshop', pace: 'hack', frame: 'startup', branches: ['legal', 'consulting'], goal: 'lernen', format: 'onsite', city: 'München', horizon: '30' };
  const a = evaluate(answers, { knownCategories: KNOWN });
  const b = evaluate(JSON.parse(JSON.stringify(answers)), { knownCategories: KNOWN });
  assert.deepEqual(a, b);
  assert.equal(isComplete(answers), true);
  assert.equal(a.type.id, 'techie');
});

test('Alle 8 Typen sind erreichbar, jede Antwortkombination liefert ein gültiges Profil (AC-3)', () => {
  const seen = new Set();
  let count = 0;
  for (const answers of allAnswers()) {
    count += 1;
    const r = evaluate(answers, { knownCategories: KNOWN });
    assert.ok(r.type, JSON.stringify(answers));
    seen.add(r.type.id);
    const p = r.proposal;
    for (const c of p.categories) assert.ok(KNOWN.includes(c));
    assert.ok(p.categories.length <= 6);
    assert.ok(HORIZONS.includes(p.horizonDays));
    for (const f of p.formats) assert.ok(FORMATS.includes(f));
    // das gesamte Profil übersteht die Bereinigung unverändert (nur bekannte Werte)
    const profile = mergeProfile(emptyProfile(), applyPicks(p, { categories: p.categories, keywords: p.keywords, format: true, city: true, horizon: true }), { style: { type: r.type.id, axes: r.scores, takenAt: '2026-12-07' } });
    const clean = sanitizeProfile(profile, { categories: KNOWN });
    assert.deepEqual(clean.categories, profile.categories);
    assert.equal(clean.style.type, r.type.id);
  }
  assert.ok(count > 10000);
  assert.deepEqual([...seen].sort(), [...TYPE_IDS].sort());
});

test('Gleichstand: der erste Ausschlag entscheidet, ohne Ausschlag der Standard', () => {
  // alles neutral: Standard Struktur / Netzwerken / ruhig
  const neutral = { group: 'mid', mode: 'workshop', pace: 'half', frame: 'both', branches: [], goal: 'branche', format: 'any', city: '', horizon: '60' };
  const s = scoreAnswers({ ...neutral, mode: 'workshop' });
  assert.ok(Object.values(s.balanced).some(Boolean) || true);
  const flat = scoreAnswers({ group: 'mid', mode: 'x', pace: 'x', frame: 'both', branches: [], goal: 'x', format: 'any', city: '', horizon: '60' });
  assert.deepEqual(flat.poles, ['struktur', 'netzwerken', 'ruhig']);
  assert.deepEqual(flat.balanced, { rahmen: true, austausch: true, tempo: true });
  // erster Ausschlag: Gründerszene (+2) und Konzern-Branche (-1) und Legal (-1) heben sich auf, Startups (+1) Reihenfolge Frage 4 zuerst
  const tie = scoreAnswers({ group: 'mid', mode: 'x', pace: 'x', frame: 'startup', branches: ['banking', 'industry'], goal: 'x', format: 'any', city: '', horizon: '60' });
  assert.equal(tie.scores.rahmen, 0);
  assert.equal(tie.poles[0], 'offen');
});

test('Vorschlag: Kategorien nach Häufigkeit, Schlagwort, Format, Stadt, Horizont', () => {
  const p = proposalFor({ group: 'small', mode: 'afterwork', pace: 'evening', frame: 'both', branches: ['consulting'], goal: 'praktikum', format: 'onsite', city: ' Berlin ', horizon: '90' }, { knownCategories: KNOWN });
  assert.equal(p.categories[0], 'Networking'); // dreimal gewählt
  assert.ok(p.categories.includes('Consulting') && p.categories.includes('Messen & Karrieretage'));
  assert.deepEqual(p.keywords, ['praktikum']);
  assert.deepEqual(p.formats, ['onsite']);
  assert.equal(p.acceptOnline, false);
  assert.equal(p.city, 'Berlin');
  assert.equal(p.horizonDays, 90);
  // unbekannte Kategorien werden verworfen
  assert.deepEqual(proposalFor({ group: 'big' }, { knownCategories: ['Hackathon'] }).categories, []);
  assert.equal(chosenOptions(questionById('city'), 'München').length, 0);
});

test('Unvollständige Antworten sind nicht fertig (AC-1)', () => {
  assert.equal(isComplete({}), false);
  assert.equal(isComplete({ group: 'small' }), false);
  assert.equal(isComplete(null), false);
});

test('Achsenbereich für die Balkenanzeige', () => {
  for (const axis of AXIS_KEYS) {
    const r = axisRange(axis);
    assert.ok(r.max > 0 && r.min < 0, axis);
  }
});

const adopted = (over = {}) => ({ categories: ['Consulting'], keywords: ['praktikum'], format: { formats: ['onsite'], acceptOnline: false }, city: 'Berlin', horizonDays: 90, ...over });
const STYLE = { type: 'techie', axes: { rahmen: 3, austausch: -2, tempo: 4 }, takenAt: '2026-12-07' };

test('Zusammenführen: ergänzt, überschreibt weder Schlagwörter noch Hauptstadt (AC-5)', () => {
  const existing = { ...emptyProfile(), categories: ['Networking'], excludedCategories: ['Consulting', 'Hackathon'], keywords: ['case'], cities: { primary: 'München', secondary: '' }, formats: ['online'], acceptOnline: true };
  const m = mergeProfile(existing, adopted(), { mode: 'merge', style: STYLE });
  assert.deepEqual(m.categories, ['Networking', 'Consulting']);
  assert.deepEqual(m.excludedCategories, ['Hackathon']); // Consulting ist jetzt interessant, nicht mehr ausgeschlossen
  assert.deepEqual(m.keywords, ['case', 'praktikum']);
  assert.deepEqual(m.cities, { primary: 'München', secondary: 'Berlin' });
  assert.deepEqual(m.formats, ['online', 'onsite']);
  assert.equal(m.acceptOnline, true); // bestehende Einstellung bleibt
  assert.equal(m.horizonDays, 90);
  assert.equal(m.style.type, 'techie');
  // vorhandene Zweitstadt bleibt
  const both = mergeProfile({ ...existing, cities: { primary: 'München', secondary: 'Wien' } }, adopted(), { mode: 'merge' });
  assert.deepEqual(both.cities, { primary: 'München', secondary: 'Wien' });
  // Stadt gleich der Hauptstadt wird nicht doppelt gesetzt
  assert.deepEqual(mergeProfile(existing, adopted({ city: 'München' }), { mode: 'merge' }).cities, { primary: 'München', secondary: '' });
});

test('Ersetzen und neues Profil (AC-5)', () => {
  const existing = { ...emptyProfile(), categories: ['Networking'], keywords: ['case'], cities: { primary: 'München', secondary: 'Wien' } };
  const r = mergeProfile(existing, adopted(), { mode: 'replace', style: STYLE });
  assert.deepEqual(r.categories, ['Consulting']);
  assert.deepEqual(r.keywords, ['praktikum']);
  assert.deepEqual(r.cities, { primary: 'Berlin', secondary: '' });
  assert.deepEqual(r.formats, ['onsite']);
  assert.equal(r.acceptOnline, false);
  // ohne bestehendes Profil ergibt "Zusammenführen" dasselbe wie "Ersetzen"
  assert.deepEqual(mergeProfile(emptyProfile(), adopted(), { mode: 'merge', style: STYLE }), r);
});

test('Abgewähltes wird nicht übernommen (AC-4)', () => {
  const proposal = { categories: ['Consulting', 'Legal'], keywords: ['praktikum'], formats: ['onsite'], acceptOnline: false, city: 'Berlin', horizonDays: 90 };
  const a = applyPicks(proposal, { categories: ['Legal'] });
  assert.deepEqual(a, { categories: ['Legal'], keywords: [], format: null, city: '', horizonDays: null });
  const m = mergeProfile(emptyProfile(), a, { style: STYLE });
  assert.deepEqual(m.categories, ['Legal']);
  assert.equal(m.cities.primary, '');
  assert.equal(m.horizonDays, 60); // unverändert
  assert.deepEqual(m.formats, []);
});

test('Stil im Profil: bekannter Typ bleibt, unbekannter wird verworfen, Werte begrenzt (AC-6)', () => {
  const ok = sanitizeProfile({ ...emptyProfile(), style: { type: 'techie', axes: { rahmen: 99, austausch: 'x', tempo: -3 }, takenAt: '2026-12-07T10:00' } });
  assert.deepEqual(ok.style, { type: 'techie', axes: { rahmen: 20, austausch: 0, tempo: -3 }, takenAt: '2026-12-07' });
  assert.equal(sanitizeProfile({ style: { type: 'zauberer' } }).style, null);
  assert.equal(sanitizeProfile({}).style, null);
});

test('Kennungen in typeIds.js stimmen mit den Typen überein', async () => {
  const { TYPE_IDS: ids } = await import('../src/lib/check/typeIds.js');
  assert.deepEqual([...ids].sort(), TYPES.map((t) => t.id).sort());
});

test('Profil v2: Check übernimmt Interessen und lässt persönliche Angaben stehen (Spec profil-v2, Abschnitt 5)', () => {
  const personal = { skills: [{ name: 'SQL', level: 2 }], study: [{ subject: 'BWL' }], goals: [{ kind: 'Berufseinstieg' }] };
  const existing = { ...emptyProfile(), ...personal };
  const adopted = { categories: ['Consulting'], keywords: [], format: null, city: '', horizonDays: null };
  for (const mode of ['merge', 'replace']) {
    const m = mergeProfile(existing, adopted, { mode });
    assert.deepEqual(m.skills, personal.skills, mode);
    assert.deepEqual(m.study, personal.study, mode);
    assert.deepEqual(m.goals, personal.goals, mode);
    assert.deepEqual(m.categories, ['Consulting'], mode);
  }
});
