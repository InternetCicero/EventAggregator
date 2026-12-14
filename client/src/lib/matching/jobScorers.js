// Teilbewertungen für Stellen (Spec 2026-12-14-job-passung). Wie bei Events liefert jede Teilbewertung
// null (Profilfeld leer, nicht anwendbar) oder { points, max, reason }.
import { fold, matchesCity, matchTerm } from './normalize.js';
import { profileTerms } from './profile.js';
import { HIT, JOB_WEIGHTS as W } from './weights.js';

// Stellenarten je Zielart
const TYPES_OF_GOAL = {
  'Praktikum finden': ['praktikum', 'pflichtpraktikum'],
  Berufseinstieg: ['berufseinstieg', 'trainee'],
  Werkstudentenstelle: ['werkstudent'],
  'Fähigkeit lernen': ['praktikum', 'foerderprogramm', 'trainee'],
  Gründen: ['foerderprogramm'],
  'Netzwerk aufbauen': ['foerderprogramm'],
};
const TYPE_LABELS = { praktikum: 'Praktikum', pflichtpraktikum: 'Pflichtpraktikum', werkstudent: 'Werkstudent', abschlussarbeit: 'Abschlussarbeit', trainee: 'Traineeship', berufseinstieg: 'Berufseinstieg', foerderprogramm: 'Förderprogramm' };

function typeScorer(job, profile) {
  const goals = profile.goals ?? [];
  if (!goals.length) return null;
  const hit = goals.find((g) => (TYPES_OF_GOAL[g.kind] ?? []).includes(job.job_type));
  return { points: hit ? W.type : 0, max: W.type, reason: hit ? `${TYPE_LABELS[job.job_type] ?? job.job_type} passt zu deinem Ziel „${hit.kind}“` : null };
}

// Trefferstärke eines Begriffs: Titel stark, Beschreibung schwächer, Synonym etwas weniger
function termStrength(job, term) {
  const t = matchTerm(job.title, term);
  if (t) return { strength: t === 'exact' ? HIT.keywordStrong : HIT.keywordStrong * HIT.synonym, where: 'im Titel' };
  const d = matchTerm(job.description, term);
  return d ? { strength: (d === 'exact' ? HIT.keywordWeak : HIT.keywordWeak * HIT.synonym), where: 'in der Beschreibung' } : null;
}

const REASONS = {
  goal: (t) => `passt zu deinem Ziel: ${t.label} in ${t.term}`,
  skill: (t) => `passt zu deiner Fähigkeit „${t.term}“`,
  study: (t) => `passt zu deinem Studium: ${t.term}`,
  experience: (t) => `passt zu deiner Erfahrung: ${t.term}`,
};

function profileScorer(job, profile) {
  const terms = profileTerms(profile);
  if (!terms.length) return null;
  let total = 0;
  let best = null;
  for (const t of terms) {
    const hit = termStrength(job, t.term);
    if (!hit) continue;
    total += hit.strength;
    if (!best || hit.strength > best.strength || (hit.strength === best.strength && t.rank < best.rank)) best = { strength: hit.strength, rank: t.rank, reason: REASONS[t.kind](t) };
  }
  return { points: W.profile * Math.min(1, total), max: W.profile, reason: best ? best.reason : null };
}

function keywordScorer(job, profile) {
  if (!profile.keywords.length) return null;
  let total = 0;
  let best = null;
  for (const k of profile.keywords) {
    const hit = termStrength(job, k);
    if (!hit) continue;
    total += hit.strength;
    if (!best || hit.strength > best.strength) best = { ...hit, keyword: k };
  }
  return { points: W.keyword * Math.min(1, total), max: W.keyword, reason: best ? `„${best.keyword}“ ${best.where}` : null };
}

function locationScorer(job, profile) {
  const { primary, secondary } = profile.cities;
  if (!primary && !secondary) return null;
  const options = [];
  if (job.work_mode !== 'remote') {
    if (matchesCity(job.location, primary)) options.push({ share: HIT.primaryCity, reason: `in ${primary}` });
    else if (matchesCity(job.location, secondary)) options.push({ share: HIT.secondaryCity, reason: `in ${secondary}` });
  }
  if (profile.acceptOnline && (job.work_mode === 'remote' || job.work_mode === 'hybrid')) options.push({ share: HIT.online, reason: job.work_mode === 'remote' ? 'remote' : 'auch remote' });
  const best = options.sort((a, b) => b.share - a.share)[0];
  return { points: best ? W.location * best.share : 0, max: W.location, reason: best ? best.reason : null };
}

const MODE_TO_FORMAT = { remote: 'online', onsite: 'onsite', hybrid: 'hybrid' };
function workModeScorer(job, profile) {
  if (!profile.formats.length) return null;
  if (!job.work_mode) return { points: W.workMode * HIT.unknownFormat, max: W.workMode, reason: null };
  const hit = profile.formats.includes(MODE_TO_FORMAT[job.work_mode]);
  return { points: hit ? W.workMode : 0, max: W.workMode, reason: hit ? `Arbeitsmodell ${{ remote: 'Remote', onsite: 'Vor Ort', hybrid: 'Hybrid' }[job.work_mode]}` : null };
}

function currentStudy(profile) {
  const list = profile.study ?? [];
  return list.find((s) => s.current) ?? list.at(-1) ?? null;
}
function degreeScorer(job, profile) {
  const study = currentStudy(profile);
  if (!study?.degree || !job.degree_level) return null;
  if (job.degree_level === 'egal') return { points: W.degree * 0.5, max: W.degree, reason: null };
  const fits = { bachelor: ['Bachelor'], master: ['Master'], beides: ['Bachelor', 'Master'] }[job.degree_level] ?? [];
  const hit = fits.includes(study.degree);
  return { points: hit ? W.degree : 0, max: W.degree, reason: hit ? `für ${study.degree}` : null };
}

const LANGUAGE_CODES = { deutsch: 'de', german: 'de', englisch: 'en', english: 'en', franzoesisch: 'fr', french: 'fr', spanisch: 'es', spanish: 'es' };
const LANGUAGE_NAMES = { de: 'Deutsch', en: 'Englisch', fr: 'Französisch', es: 'Spanisch' };
const GOOD_LEVELS = ['B2', 'C1', 'C2', 'Muttersprache'];
function languageScorer(job, profile) {
  const wanted = String(job.languages ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!wanted.length || !(profile.languages ?? []).length) return null;
  const have = new Set();
  for (const l of profile.languages) {
    const code = LANGUAGE_CODES[fold(l.name)];
    if (code && (!l.level || GOOD_LEVELS.includes(l.level))) have.add(code);
  }
  const met = wanted.filter((c) => have.has(c));
  return { points: (W.language * met.length) / wanted.length, max: W.language, reason: met.length ? `Sprache ${met.map((c) => LANGUAGE_NAMES[c] ?? c).join(', ')}` : null };
}

// Erfahrung aus dem Konto (nur mit Konto, nur Aufschlag, gedeckelt). Nicht Teil des Maximums: wer nichts hat, verliert nichts.
function experienceScorer(job, profile, { signals }) {
  if (!signals) return null;
  let share = 0;
  let reason = null;
  const matching = (signals.doneProjects ?? []).filter((p) => matchTerm(`${job.title} ${job.description ?? ''}`, p.category) || (p.skills ?? []).some((s) => matchTerm(`${job.title} ${job.description ?? ''}`, s)));
  if (matching.length) {
    share += Math.min(0.6, matching.length * 0.3);
    reason = `${matching.length} abgeschlossene${matching.length === 1 ? 's' : ''} Projekt${matching.length === 1 ? '' : 'e'} in diesem Bereich`;
  }
  if (signals.recommendations > 0 && matching.length) share += 0.2;
  if (signals.level >= 3 && matching.length) share += 0.2;
  if (share === 0) return null;
  return { points: W.experienceBonus * Math.min(1, share), max: 0, reason };
}

export const JOB_SCORERS = [experienceScorer, typeScorer, profileScorer, keywordScorer, locationScorer, workModeScorer, degreeScorer, languageScorer];

// Frist vorbei: ausgeschlossen
export function excludeJob(job, profile, { today }) {
  return Boolean(job.deadline) && job.deadline < today;
}
