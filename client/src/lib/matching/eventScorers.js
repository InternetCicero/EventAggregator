// Teilbewertungen und Ausschlussregeln für Events (Spec 6.3). Jede
// Teilbewertung liefert null (nicht anwendbar, weil das Profilfeld leer ist)
// oder { points, max, reason }. Die Reihenfolge der Liste ist zugleich die
// Reihenfolge der Begründungen (AC-19).
import { containsPhrase, matchTerm, matchesCity } from './normalize.js';
import { profileTerms } from './profile.js';
import { dayOf, daysBetween } from './dates.js';
import { HIT, WEIGHTS } from './weights.js';

const FORMAT_LABELS = { online: 'Online', onsite: 'Vor Ort', hybrid: 'Hybrid' };

function categoryScorer(event, profile) {
  if (!profile.categories.length) return null;
  const hit = profile.categories.includes(event.category);
  return { points: hit ? WEIGHTS.category : 0, max: WEIGHTS.category, reason: hit ? `Kategorie ${event.category}` : null };
}

// Trefferstärke eines Schlagworts: Tag oder Titel = stark, Beschreibung = schwach; ein Synonym zählt etwas weniger als das Wort selbst
function keywordHit(event, keyword) {
  const field = (text, strength, where) => {
    const m = matchTerm(text, keyword);
    return m ? { strength: m === 'exact' ? strength : strength * HIT.synonym, where } : null;
  };
  const tagHits = (Array.isArray(event.tags) ? event.tags : []).map((t) => field(t, HIT.keywordStrong, 'als Tag')).filter(Boolean);
  const hits = [...tagHits, field(event.title, HIT.keywordStrong, 'im Titel'), field(event.description, HIT.keywordWeak, 'in der Beschreibung')].filter(Boolean);
  return hits.sort((a, b) => b.strength - a.strength)[0] ?? null;
}

function keywordScorer(event, profile) {
  if (!profile.keywords.length) return null;
  let total = 0;
  let best = null;
  for (const keyword of profile.keywords) {
    const hit = keywordHit(event, keyword);
    if (!hit) continue;
    total += hit.strength;
    if (!best || hit.strength > best.strength) best = { ...hit, keyword };
  }
  return {
    points: WEIGHTS.keyword * Math.min(1, total),
    max: WEIGHTS.keyword,
    reason: best ? `„${best.keyword}“ ${best.where}` : null,
  };
}

// Profil-Bezug (Spec 2026-12-11-profil-v2, Abschnitt 7): Fähigkeiten, Ziel-Bereiche und Studienfach.
// Treffer in Tag, Titel oder Kategorie zählen stark, in der Beschreibung schwächer. Ohne diese Felder
// (z. B. ein v1-Profil) liefert die Teilbewertung null und die Rangfolge bleibt unverändert.
const REASONS = {
  goal: (t) => `passt zu deinem Ziel: ${t.label} in ${t.term}`,
  skill: (t) => `passt zu deiner Fähigkeit „${t.term}“`,
  study: (t) => `passt zu deinem Studium: ${t.term}`,
  experience: (t) => `passt zu deiner Erfahrung: ${t.term}`,
};

function profileScorer(event, profile) {
  const terms = profileTerms(profile);
  if (!terms.length) return null;
  let total = 0;
  let best = null;
  for (const t of terms) {
    let strength = 0;
    const cat = matchTerm(event.category, t.term);
    if (cat) strength = cat === 'exact' ? HIT.keywordStrong : HIT.keywordStrong * HIT.synonym;
    else strength = keywordHit(event, t.term)?.strength ?? 0;
    if (!strength) continue;
    total += strength;
    if (!best || strength > best.strength || (strength === best.strength && t.rank < best.rank)) best = { strength, rank: t.rank, reason: REASONS[t.kind](t) };
  }
  return { points: WEIGHTS.profile * Math.min(1, total), max: WEIGHTS.profile, reason: best ? best.reason : null };
}

// Ort zählt nur, wenn eine Stadt angegeben ist; "Online okay" verändert
// dann nur die Wertung von Online- und Hybrid-Events.
function locationScorer(event, profile) {
  const { primary, secondary } = profile.cities;
  if (!primary && !secondary) return null;
  const options = [];
  if (event.format !== 'online') {
    if (matchesCity(event.location, primary)) options.push({ share: HIT.primaryCity, reason: `in ${primary}` });
    else if (matchesCity(event.location, secondary)) options.push({ share: HIT.secondaryCity, reason: `in ${secondary}` });
  }
  if (profile.acceptOnline && (event.format === 'online' || event.format === 'hybrid')) {
    options.push({ share: HIT.online, reason: event.format === 'online' ? 'online' : 'auch online' });
  }
  const best = options.sort((a, b) => b.share - a.share)[0];
  return { points: best ? WEIGHTS.location * best.share : 0, max: WEIGHTS.location, reason: best ? best.reason : null };
}

function formatScorer(event, profile) {
  if (!profile.formats.length) return null;
  if (!event.format) return { points: WEIGHTS.format * HIT.unknownFormat, max: WEIGHTS.format, reason: null };
  const hit = profile.formats.includes(event.format);
  return { points: hit ? WEIGHTS.format : 0, max: WEIGHTS.format, reason: hit ? `Format ${FORMAT_LABELS[event.format]}` : null };
}

function timeScorer(event, profile, { today }) {
  const days = Math.max(0, daysBetween(today, dayOf(event.start_date)));
  const running = dayOf(event.start_date) < today;
  const share = running ? 1 : Math.max(0, 1 - days / profile.horizonDays);
  let reason;
  if (running) reason = 'läuft gerade';
  else if (days === 0) reason = 'heute';
  else if (days === 1) reason = 'morgen';
  else reason = `in ${days} Tagen`;
  return { points: WEIGHTS.time * share, max: WEIGHTS.time, reason };
}

// Ein offener Schritt, der mit diesem Event verknüpft ist (Spec 2026-12-14-teilnahme-xp): echte Grundlage für den Aufschlag
function linkedStepScorer(event, profile) {
  const hit = (profile.goals ?? []).some((g) => (g.steps ?? []).some((st) => st.eventId === event.id && st.done !== true));
  return hit ? { points: WEIGHTS.linkedStep, max: WEIGHTS.linkedStep, reason: 'gehört zu einem deiner Schritte' } : null;
}

export const EVENT_SCORERS = [linkedStepScorer, categoryScorer, keywordScorer, profileScorer, locationScorer, formatScorer, timeScorer];

// AC-13: ausgeschlossene Kategorie, schon vorbei, oder jenseits des Zeitraums
export function excludeEvent(event, profile, { today }) {
  if (profile.excludedCategories.includes(event.category)) return true;
  const start = dayOf(event.start_date);
  const end = dayOf(event.end_date) || start;
  if (!start || end < today) return true;
  return daysBetween(today, start) > profile.horizonDays;
}
