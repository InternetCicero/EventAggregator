// Profil für "Für dich" und Profil v2 (Spec 2026-12-11-profil-v2, Abschnitt 5).
// Liegt im localStorage des Browsers; mit Konto kann man es verschlüsselt ins
// Konto speichern. storage wird übergeben, damit sich alles ohne Browser testen lässt.
import { fold } from './normalize.js';
import { TYPE_IDS } from '../check/typeIds.js';

export const STORAGE_KEY = 'studenthub.profile';
export const PROFILE_VERSION = 2;
const READABLE_VERSIONS = [1, 2]; // v1 wird beim Laden ohne Verlust zu v2
export const HORIZONS = [30, 60, 90];
export const FORMATS = ['online', 'onsite', 'hybrid'];

const MAX_KEYWORDS = 15;
const MAX_KEYWORD_LENGTH = 40;
const MAX_CITY_LENGTH = 60;
const MAX_TEXT = 80;

// Feste Auswahllisten (Spec Abschnitt 5)
export const DEGREES = ['Bachelor', 'Master', 'Staatsexamen', 'Diplom', 'Promotion', 'Sonstiges'];
export const EXPERIENCE_KINDS = ['Praktikum', 'Werkstudent', 'Vollzeit', 'Ehrenamt', 'Projekt', 'Sonstiges'];
export const SKILL_LEVELS = [1, 2, 3]; // Grundlagen, sicher, sehr gut
export const LANGUAGE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Muttersprache'];
export const GOAL_KINDS = ['Praktikum finden', 'Berufseinstieg', 'Werkstudentenstelle', 'Netzwerk aufbauen', 'Fähigkeit lernen', 'Gründen', 'Sonstiges'];
export const GOAL_HORIZONS = ['dieses Semester', 'dieses Jahr', 'später'];
export const IMPORT_METHODS = ['pdf', 'text', 'ki'];
export const LIMITS = { study: 4, experience: 15, experienceKeywords: 8, skills: 30, languages: 8, goals: 3, goalNote: 200, goalSteps: 8, stepText: 100 };

export function emptyProfile() {
  return {
    version: PROFILE_VERSION,
    categories: [],
    excludedCategories: [],
    keywords: [],
    cities: { primary: '', secondary: '' },
    acceptOnline: true,
    formats: [],
    horizonDays: 60,
    style: null, // Ergebnis des Arbeitsstil-Checks: { type, axes, takenAt }
    study: [],
    experience: [],
    skills: [],
    languages: [],
    goals: [],
    cvImport: null, // { importedAt, method }, nie Inhalte des CVs
    updatedAt: null,
  };
}

function uniqueStrings(list) {
  return [...new Set((Array.isArray(list) ? list : []).filter((v) => typeof v === 'string' && v.trim()))];
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  // Steuer- und Formatzeichen (z. B. unsichtbare Umkehrzeichen) fallen weg; gekürzt wird nach Zeichen, nicht mitten im Emoji
  const clean = value.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (/\s/.test(c) ? ' ' : '')).replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : Array.from(clean).slice(0, max).join('');
}

function sanitizeStyle(raw) {
  if (!raw || typeof raw !== 'object' || !TYPE_IDS.includes(raw.type)) return null;
  const num = (v) => (Number.isFinite(Number(v)) ? Math.max(-20, Math.min(20, Math.round(Number(v)))) : 0);
  const axes = raw.axes && typeof raw.axes === 'object' ? raw.axes : {};
  return {
    type: raw.type,
    axes: { rahmen: num(axes.rahmen), austausch: num(axes.austausch), tempo: num(axes.tempo) },
    takenAt: typeof raw.takenAt === 'string' ? raw.takenAt.slice(0, 10) : null,
  };
}

const oneOf = (value, list) => (list.includes(value) ? value : null);
const MAX_YEAR = new Date().getFullYear() + 8;
function year(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1980 && n <= MAX_YEAR ? n : null;
}
// Monat als JJJJ-MM
function month(value) {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return year(value.slice(0, 4)) ? value : null;
}
const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Bereinigt eine Liste: nur Objekte, jedes einzeln bereinigt, leere und doppelte Einträge fallen weg
function cleanList(list, max, clean, keyOf) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    if (!isObject(raw)) continue;
    const item = clean(raw);
    if (!item) continue;
    const key = keyOf(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length === max) break;
  }
  return out;
}

function cleanStudy(r) {
  const item = {
    degree: oneOf(r.degree, DEGREES),
    subject: cleanText(r.subject, MAX_TEXT),
    university: cleanText(r.university, MAX_TEXT),
    startYear: year(r.startYear),
    endYear: year(r.endYear),
    current: r.current === true,
  };
  return item.subject || item.university ? item : null;
}

function cleanExperience(r) {
  const keywords = [];
  for (const k of Array.isArray(r.keywords) ? r.keywords : []) {
    const text = cleanText(k, MAX_KEYWORD_LENGTH);
    if (text && !keywords.some((x) => fold(x) === fold(text))) keywords.push(text);
    if (keywords.length === LIMITS.experienceKeywords) break;
  }
  const item = {
    kind: oneOf(r.kind, EXPERIENCE_KINDS),
    organization: cleanText(r.organization, MAX_TEXT),
    role: cleanText(r.role, MAX_TEXT),
    startMonth: month(r.startMonth),
    endMonth: month(r.endMonth),
    current: r.current === true,
    keywords,
  };
  return item.organization || item.role ? item : null;
}

function cleanSkill(r) {
  const name = cleanText(r.name, MAX_KEYWORD_LENGTH);
  return name ? { name, level: oneOf(Number(r.level), SKILL_LEVELS) } : null;
}

function cleanLanguage(r) {
  const name = cleanText(r.name, MAX_KEYWORD_LENGTH);
  return name ? { name, level: oneOf(r.level, LANGUAGE_LEVELS) } : null;
}

function cleanGoal(r) {
  const kind = oneOf(r.kind, GOAL_KINDS);
  if (!kind) return null;
  const steps = cleanSteps(r.steps);
  return {
    kind,
    field: cleanText(r.field, MAX_TEXT),
    horizon: oneOf(r.horizon, GOAL_HORIZONS),
    note: cleanText(r.note, LIMITS.goalNote),
    ...(steps.length ? { steps } : {}), // ohne Schritte bleibt das Ziel wie in älteren Profilen
  };
}

// Eigene Schritte eines Ziels (Spec 2026-12-14-ziele-level, Abschnitt 5): { text, done }, höchstens 8, Doppelte zusammengefasst
export function cleanSteps(list) {
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || typeof r !== 'object') continue;
    const text = cleanText(r.text, LIMITS.stepText);
    const key = fold(text);
    if (!text || seen.has(key)) continue;
    seen.add(key);
    const eventId = Number.isInteger(r.eventId) && r.eventId > 0 && r.eventId < 1e9 ? r.eventId : null;
    out.push({ text, done: r.done === true, ...(eventId ? { eventId } : {}) });
    if (out.length >= LIMITS.goalSteps) break;
  }
  return out;
}

function cleanImport(r) {
  if (!isObject(r) || !IMPORT_METHODS.includes(r.method)) return null;
  return { method: r.method, importedAt: typeof r.importedAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.importedAt) ? r.importedAt.slice(0, 10) : null };
}

// Bereinigt ein Profil (AC-7, AC-8). Profil v1 hat die neuen Felder nicht; sie werden leer. categories: die gültigen Kategorien; ohne
// Angabe wird nicht nach Kategorie gefiltert.
export function sanitizeProfile(raw, { categories } = {}) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const known = categories ? new Set(categories) : null;
  const keep = (c) => !known || known.has(c);

  const interested = uniqueStrings(p.categories).filter(keep);
  const excluded = uniqueStrings(p.excludedCategories)
    .filter(keep)
    .filter((c) => !interested.includes(c));

  const seen = new Set();
  const keywords = [];
  for (const k of Array.isArray(p.keywords) ? p.keywords : []) {
    const text = cleanText(k, MAX_KEYWORD_LENGTH);
    const key = fold(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keywords.push(text);
    if (keywords.length === MAX_KEYWORDS) break;
  }

  const cities = p.cities && typeof p.cities === 'object' ? p.cities : {};
  return {
    version: PROFILE_VERSION,
    categories: interested,
    excludedCategories: excluded,
    keywords,
    cities: {
      primary: cleanText(cities.primary, MAX_CITY_LENGTH),
      secondary: cleanText(cities.secondary, MAX_CITY_LENGTH),
    },
    acceptOnline: p.acceptOnline !== false,
    formats: uniqueStrings(p.formats).filter((f) => FORMATS.includes(f)),
    horizonDays: HORIZONS.includes(Number(p.horizonDays)) ? Number(p.horizonDays) : 60,
    style: sanitizeStyle(p.style),
    study: cleanList(p.study, LIMITS.study, cleanStudy, (i) => fold(`${i.degree}|${i.subject}|${i.university}`)),
    experience: cleanList(p.experience, LIMITS.experience, cleanExperience, (i) => fold(`${i.organization}|${i.role}|${i.startMonth}`)),
    skills: cleanList(p.skills, LIMITS.skills, cleanSkill, (i) => fold(i.name)),
    languages: cleanList(p.languages, LIMITS.languages, cleanLanguage, (i) => fold(i.name)),
    goals: cleanList(p.goals, LIMITS.goals, cleanGoal, (i) => fold(`${i.kind}|${i.field}`)),
    cvImport: cleanImport(p.cvImport),
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt.slice(0, 10) : null,
  };
}

// Begriffe aus dem persönlichen Profil, nach denen Events durchsucht werden: Ziel-Bereiche, Fähigkeiten, Studienfach und
// Schlagworte aus der Erfahrung. rank: Vorrang bei gleicher Trefferstärke (kleiner = wichtiger).
export function profileTerms(profile) {
  const terms = [];
  for (const g of profile?.goals ?? []) if (g.field) terms.push({ term: g.field, kind: 'goal', label: g.kind, rank: 0 });
  for (const s of profile?.skills ?? []) terms.push({ term: s.name, kind: 'skill', rank: 1 });
  for (const st of profile?.study ?? []) if (st.subject) terms.push({ term: st.subject, kind: 'study', rank: 2 });
  const seen = new Set();
  for (const e of profile?.experience ?? []) {
    for (const k of e.keywords ?? []) {
      const key = fold(k);
      if (key && !seen.has(key) && seen.size < 12) {
        seen.add(key);
        terms.push({ term: k, kind: 'experience', rank: 3 });
      }
    }
  }
  return terms;
}

// Empfehlungen gibt es mit Kategorie, Schlagwort, Hauptstadt (AC-12) oder, seit dem CV-Import, auch mit Angaben aus dem
// persönlichen Profil, nach denen sich Events durchsuchen lassen (Fähigkeiten, Ziele, Studienfach, Erfahrung).
export function isActive(profile) {
  return Boolean(
    profile && (profile.categories.length || profile.keywords.length || profile.cities.primary || profileTerms(profile).length),
  );
}

// Hat das Profil überhaupt Inhalt? (Interessen oder persönliche Angaben aus Profil v2)
export function hasContent(profile) {
  return Boolean(
    profile &&
      (isActive(profile) || ['study', 'experience', 'skills', 'languages', 'goals'].some((f) => profile[f]?.length)),
  );
}

// AC-5, AC-6: fehlender, kaputter oder unzugänglicher Speicher -> leeres Profil
export function loadProfile(storage, options) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return emptyProfile();
    const parsed = JSON.parse(raw);
    if (!parsed || !READABLE_VERSIONS.includes(parsed.version)) return emptyProfile();
    return sanitizeProfile(parsed, options);
  } catch {
    return emptyProfile();
  }
}

// Gibt das gespeicherte Profil zurück; false, wenn der Speicher nicht geht
export function saveProfile(storage, profile, { today, silent, ...options } = {}) {
  const clean = { ...sanitizeProfile(profile, options), updatedAt: today || new Date().toISOString().slice(0, 10) };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(clean));
    // Im Browser melden, damit ein angemeldetes Konto das Profil nachzieht (lib/profile/sync.js)
    if (!silent && typeof window !== 'undefined' && storage === window.localStorage) window.dispatchEvent(new Event('studenthub:profile-saved'));
    return clean;
  } catch {
    return false;
  }
}

export function clearProfile(storage) {
  try {
    storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

// Ein Klick auf eine Kategorie: neutral -> interessiert -> nicht interessiert -> neutral.
// Eine Kategorie steht so nie in beiden Listen (AC-8).
export function cycleCategory(profile, category) {
  const interested = profile.categories.includes(category);
  const excluded = profile.excludedCategories.includes(category);
  const without = (list) => list.filter((c) => c !== category);
  if (interested) {
    return { ...profile, categories: without(profile.categories), excludedCategories: [...profile.excludedCategories, category] };
  }
  if (excluded) return { ...profile, excludedCategories: without(profile.excludedCategories) };
  return { ...profile, categories: [...profile.categories, category] };
}
