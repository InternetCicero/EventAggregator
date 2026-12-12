// Vorschläge aus dem CV-Ergebnis (Spec 2026-12-11-profil-v2, 6.3): Doppelte zu vorhandenen Einträgen
// werden nicht erneut vorgeschlagen; "Übernehmen" schreibt nur die abgehakten Einträge in den Entwurf.
import { LIMITS, sanitizeProfile } from '../matching/profile.js';

const fold = (s) =>
  String(s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const SECTIONS = [
  { key: 'study', title: 'Studium', limit: LIMITS.study },
  { key: 'experience', title: 'Erfahrung', limit: LIMITS.experience },
  { key: 'skills', title: 'Fähigkeiten', limit: LIMITS.skills },
  { key: 'languages', title: 'Sprachen', limit: LIMITS.languages },
  { key: 'categories', title: 'Interessen', limit: Infinity },
];

const KEYS = {
  study: (i) => fold(`${i.degree}|${i.subject}|${i.university}`),
  experience: (i) => fold(`${i.organization}|${i.role}|${i.startMonth}`),
  skills: (i) => fold(i.name),
  languages: (i) => fold(i.name),
  categories: (c) => fold(c),
};

// Eine lesbare Zeile je Eintrag
export function describe(key, item) {
  const years = (a, b, cur) => (a ? `${a}–${cur ? 'heute' : b ?? ''}` : '');
  const months = (a, b, cur) => (a ? `${a}–${cur ? 'heute' : b ?? ''}` : '');
  const join = (...parts) => parts.filter(Boolean).join(', ');
  if (key === 'study') return join(join(item.degree, item.subject), item.university, years(item.startYear, item.endYear, item.current));
  if (key === 'experience') return join(item.kind, item.role, item.organization, months(item.startMonth, item.endMonth, item.current));
  if (key === 'skills') return item.level ? `${item.name} (${['', 'Grundlagen', 'sicher', 'sehr gut'][item.level]})` : item.name;
  if (key === 'languages') return item.level ? `${item.name} (${item.level})` : item.name;
  return String(item);
}

// parsed: Ergebnis von parseCv oder eines geprüften KI-JSON. draft: aktuelles Formular.
// Rückgabe: je Abschnitt die neuen Einträge. Mehr als Platz im Profil ist, wird gar nicht erst vorgeschlagen.
export function buildSuggestions(parsed, draft) {
  const out = {};
  for (const { key, limit } of SECTIONS) {
    const have = new Set((key === 'categories' ? draft.categories : draft[key] ?? []).map(KEYS[key]));
    const room = Math.max(0, limit - (key === 'categories' ? 0 : (draft[key] ?? []).length));
    const fresh = [];
    for (const item of parsed?.[key] ?? []) {
      const k = KEYS[key](item);
      if (!k || have.has(k)) continue;
      have.add(k);
      if (key === 'categories' && draft.excludedCategories.includes(item)) continue; // bewusst ausgeschlossen
      fresh.push(item);
    }
    out[key] = fresh.slice(0, room);
  }
  return out;
}

export function hasSuggestions(suggestions) {
  return SECTIONS.some(({ key }) => suggestions?.[key]?.length);
}

// selected: { study: [index, …], … } Indizes in suggestions. method: pdf | text | ki.
export function applySuggestions(draft, suggestions, selected, { method, today = new Date(), categories } = {}) {
  const next = { ...draft };
  let added = 0;
  for (const { key } of SECTIONS) {
    const chosen = (selected?.[key] ?? []).map((i) => suggestions[key][i]).filter((x) => x !== undefined);
    if (!chosen.length) continue;
    added += chosen.length;
    next[key] = [...(draft[key] ?? []), ...chosen];
  }
  if (!added) return { draft, added: 0 };
  next.cvImport = { method, importedAt: today.toISOString().slice(0, 10) };
  // Bereinigung wie beim Speichern: Grenzen, erlaubte Werte, keine Doppelten
  const clean = sanitizeProfile(next, { categories });
  return { draft: { ...clean, updatedAt: draft.updatedAt }, added };
}
