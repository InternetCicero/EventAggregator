// Vorschlag des Checks in ein bestehendes Profil übernehmen (Spec 2026-12-07-arbeitsstil-check, AC-4, AC-5).
import { emptyProfile, isActive } from '../matching/profile.js';

// Persönliche Angaben aus Profil v2; der Check betrifft nur die Interessen und lässt sie immer stehen
const PERSONAL_FIELDS = ['study', 'experience', 'skills', 'languages', 'goals', 'cvImport'];

const union = (a, b) => [...new Set([...a, ...b])];

// picked: Teile des Vorschlags, die die Person übernehmen will; fehlende Felder gelten als abgewählt
export function applyPicks(proposal, picks) {
  const p = picks || {};
  return {
    categories: proposal.categories.filter((c) => p.categories?.includes(c)),
    keywords: proposal.keywords.filter((k) => p.keywords?.includes(k)),
    format: p.format ? { formats: proposal.formats, acceptOnline: proposal.acceptOnline } : null,
    city: p.city ? proposal.city : '',
    horizonDays: p.horizon ? proposal.horizonDays : null,
  };
}

// mode "merge": ergänzt, ohne Schlagwörter und gesetzte Städte zu überschreiben; "replace": ersetzt die Interessen vollständig
export function mergeProfile(existing, adopted, { mode = 'merge', style = null } = {}) {
  const base = mode === 'replace' || !isActive(existing) ? emptyProfile() : { ...existing, cities: { ...existing.cities } };
  const out = { ...base };
  for (const f of PERSONAL_FIELDS) if (existing && existing[f] !== undefined) out[f] = existing[f];
  out.categories = union(base.categories, adopted.categories);
  out.excludedCategories = base.excludedCategories.filter((c) => !out.categories.includes(c));
  out.keywords = union(base.keywords, adopted.keywords);
  if (adopted.city) {
    if (!base.cities.primary) out.cities = { ...base.cities, primary: adopted.city };
    else if (!base.cities.secondary && base.cities.primary !== adopted.city) out.cities = { ...base.cities, secondary: adopted.city };
  }
  if (adopted.format) {
    // ein bestehendes Profil behält seine Formateinstellung; nur ein neues Profil bekommt die Wahl
    const keepFormat = mode === 'merge' && isActive(existing);
    out.formats = keepFormat ? union(base.formats, adopted.format.formats) : adopted.format.formats;
    out.acceptOnline = keepFormat ? base.acceptOnline : adopted.format.acceptOnline;
  }
  if (adopted.horizonDays) out.horizonDays = adopted.horizonDays;
  out.style = style;
  return out;
}
