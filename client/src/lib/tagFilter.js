// Tag-Filter der Event-Übersicht (Spec 2026-12-05-tag-filter): Mehrfachauswahl mit ODER,
// Zählung, Adresse. Rein und ohne React, damit es sich ohne Browser testen lässt.

// Doppelte Schreibweisen: gilt nur für Anzeige und Filter, die Datenbank bleibt unverändert.
export const TAG_ALIASES = {
  uni: 'universität',
  strategyand: 'strategy&',
};

// Herkunfts-Tags (sagen, woher ein Event stammt): nicht in der kurzen Leiste, unter "Alle Tags" wählbar.
export const SOURCE_TAGS = ['hackathonhub', 'e-fellows', 'hhl', 'börsen-zeitung'];

export const BAR_LIMIT = 10;

export function normalizeTag(tag) {
  const t = String(tag || '').trim().toLowerCase();
  return TAG_ALIASES[t] || t;
}

export function uniqueTags(tags = []) {
  return [...new Set(tags.map(normalizeTag).filter(Boolean))];
}

// ODER: Ein Event passt, wenn es mindestens einen gewählten Tag hat. Ohne Auswahl passt alles.
export function filterByTags(events, selected) {
  if (selected.length === 0) return events;
  const wanted = new Set(selected);
  return events.filter((e) => uniqueTags(e.tags).some((t) => wanted.has(t)));
}

// [{ tag, count }] nach Häufigkeit, bei Gleichstand alphabetisch; ein Event zählt je Tag einmal.
export function countTags(events) {
  const counts = new Map();
  for (const e of events) {
    for (const t of uniqueTags(e.tags)) counts.set(t, (counts.get(t) || 0) + 1);
  }
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'de'));
}

// Kurze Leiste: die häufigsten Tags ohne Herkunfts-Tags, dazu immer alle gewählten.
export function barTags(counts, selected, limit = BAR_LIMIT) {
  const top = counts.filter((c) => !SOURCE_TAGS.includes(c.tag)).slice(0, limit);
  const shown = new Set(top.map((c) => c.tag));
  const extra = selected
    .filter((t) => !shown.has(t))
    .map((tag) => ({ tag, count: counts.find((c) => c.tag === tag)?.count || 0 }));
  return [...top, ...extra];
}

// Vollständige Liste, optional durch Suchtext eingegrenzt; gewählte ohne Treffer bleiben sichtbar.
export function searchTags(counts, selected, query = '') {
  const missing = selected.filter((t) => !counts.some((c) => c.tag === t)).map((tag) => ({ tag, count: 0 }));
  const q = query.trim().toLowerCase();
  return [...counts, ...missing].filter((c) => !q || c.tag.includes(q));
}

export function toggleTag(selected, tag) {
  const t = normalizeTag(tag);
  return selected.includes(t) ? selected.filter((x) => x !== t) : [...selected, t];
}

// Auswahl steht als wiederholter "tag"-Parameter in der Adresse.
export function readTags(searchParams) {
  return uniqueTags(searchParams.getAll('tag'));
}

export function writeTags(searchParams, tags) {
  const next = new URLSearchParams(searchParams);
  next.delete('tag');
  for (const t of tags) next.append('tag', t);
  return next;
}
