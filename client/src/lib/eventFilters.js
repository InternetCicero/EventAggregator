// Filtern, Zählen und Adresse der Event-Übersicht (Spec 2026-12-28-event-suche).
// Alles rein und ohne React: Die Events werden einmal geladen und im Browser gefiltert,
// dadurch stehen Trefferzahlen und Zähler an jeder Auswahl sofort fest.
import { locate } from './geo/locate.js';
import { uniqueTags } from './tagFilter.js';

export const emptyEventFilters = {
  search: '',
  categories: [],
  format: '',
  ort: '',
  from: '',
  to: '',
  source: '',
  tags: [],
};

export const RANGE_LABELS = {
  today: 'Heute',
  weekend: 'Wochenende',
  week: 'Diese Woche',
  month: 'Dieser Monat',
};

function toIso(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Zeitraum ab heute. "Wochenende" ist Samstag und Sonntag der laufenden Woche (am Sonntag nur heute),
// "Diese Woche" endet am Sonntag.
export function rangeDates(range, today = new Date()) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = new Date(start);
  const day = start.getDay();
  if (range === 'today') return { from: toIso(start), to: toIso(start) };
  if (range === 'weekend') {
    const sat = new Date(start);
    if (day < 6 && day > 0) sat.setDate(start.getDate() + (6 - day));
    const sun = new Date(start);
    if (day !== 0) sun.setDate(start.getDate() + (7 - day));
    return { from: toIso(sat), to: toIso(sun) };
  }
  if (range === 'week') end.setDate(start.getDate() + ((7 - day) % 7));
  else if (range === 'month') end.setMonth(start.getMonth() + 1, 0);
  else return { from: '', to: '' };
  return { from: toIso(start), to: toIso(end) };
}

// Welche Schnellauswahl entspricht genau from/to? (für Chip und Hervorhebung)
export function matchingRange(from, to, today = new Date()) {
  if (!from || !to) return null;
  return (
    Object.keys(RANGE_LABELS).find((r) => {
      const d = rangeDates(r, today);
      return d.from === from && d.to === to;
    }) || null
  );
}

// ---- Suche ----

// Umlaute und Akzente vereinheitlichen: "Muenchen" findet "München"
export function fold(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function haystack(e) {
  return fold(`${e.title} ${e.description || ''} ${e.location || ''} ${e.category || ''} ${(e.tags || []).join(' ')}`);
}

// Alle Wörter müssen vorkommen (UND), Reihenfolge egal
export function matchesSearch(event, search) {
  const words = fold(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const h = haystack(event);
  return words.every((w) => h.includes(w));
}

// ---- Filtern ----

export const FACETS = ['search', 'categories', 'format', 'ort', 'range', 'source', 'tags'];

function overlapsRange(e, from, to) {
  const start = (e.start_date || '').slice(0, 10);
  const end = (e.end_date || e.start_date || '').slice(0, 10);
  if (from && end < from) return false;
  if (to && start > to) return false;
  return true;
}

function matchesPlace(e, ort) {
  if (!ort) return true;
  if (ort === 'Online') return locate(e).online;
  const p = locate(e);
  if (p.cities.includes(ort)) return true;
  return !p.cities.length && fold(e.location).includes(fold(ort));
}

export function sourceLabel(source) {
  return !source || source === 'manual' ? 'Eingereicht' : source;
}

const TESTS = {
  search: (e, f) => matchesSearch(e, f.search),
  categories: (e, f) => f.categories.length === 0 || f.categories.includes(e.category),
  format: (e, f) => !f.format || e.format === f.format,
  ort: (e, f) => matchesPlace(e, f.ort),
  range: (e, f) => overlapsRange(e, f.from, f.to),
  source: (e, f) => !f.source || sourceLabel(e.source) === f.source,
  tags: (e, f) => f.tags.length === 0 || uniqueTags(e.tags).some((t) => f.tags.includes(t)),
};

// skip: Facetten, die nicht angewendet werden (für die Zähler an dieser Facette)
export function filterEvents(events, filters, skip = []) {
  const active = FACETS.filter((k) => !skip.includes(k));
  return events.filter((e) => active.every((k) => TESTS[k](e, filters)));
}

// [{ value, count }] nach Anzahl; gezählt wird unter allen anderen Filtern
function countBy(events, filters, facet, valuesOf) {
  const counts = new Map();
  for (const e of filterEvents(events, filters, [facet])) {
    for (const v of new Set(valuesOf(e))) counts.set(v, (counts.get(v) || 0) + 1);
  }
  return counts;
}

export function facetCounts(events, filters) {
  return {
    categories: countBy(events, filters, 'categories', (e) => [e.category].filter(Boolean)),
    format: countBy(events, filters, 'format', (e) => [e.format].filter(Boolean)),
    source: countBy(events, filters, 'source', (e) => [sourceLabel(e.source)]),
    ort: countBy(events, filters, 'ort', (e) => {
      const p = locate(e);
      return [...p.cities, ...(p.online ? ['Online'] : [])];
    }),
    tags: countBy(events, filters, 'tags', (e) => uniqueTags(e.tags)),
  };
}

// Anzahl gesetzter Filter ohne die Suche (Zahl am Filterknopf)
export function activeFilterCount(f) {
  return (
    f.categories.length +
    (f.format ? 1 : 0) +
    (f.ort ? 1 : 0) +
    (f.from || f.to ? 1 : 0) +
    (f.source ? 1 : 0) +
    f.tags.length
  );
}

export function hasAnyFilter(f) {
  return Boolean(f.search) || activeFilterCount(f) > 0;
}

// ---- Adresse ----
// ?q=…&kat=…&kat=…&format=…&ort=…&von=…&bis=…&quelle=…&tag=…&ansicht=karte

export function readFilters(params) {
  return {
    search: params.get('q') || '',
    categories: params.getAll('kat'),
    format: params.get('format') || '',
    ort: params.get('ort') || '',
    from: params.get('von') || '',
    to: params.get('bis') || '',
    source: params.get('quelle') || '',
    tags: uniqueTags(params.getAll('tag')),
  };
}

export function writeFilters(params, f) {
  const next = new URLSearchParams(params);
  for (const k of ['q', 'kat', 'format', 'ort', 'von', 'bis', 'quelle', 'tag']) next.delete(k);
  if (f.search) next.set('q', f.search);
  for (const c of f.categories) next.append('kat', c);
  if (f.format) next.set('format', f.format);
  if (f.ort) next.set('ort', f.ort);
  if (f.from) next.set('von', f.from);
  if (f.to) next.set('bis', f.to);
  if (f.source) next.set('quelle', f.source);
  for (const t of f.tags) next.append('tag', t);
  return next;
}

export function toggleIn(list, value) {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

export function removeFilter(f, key) {
  if (key.startsWith('tag:')) return { ...f, tags: f.tags.filter((t) => t !== key.slice(4)) };
  if (key === 'range') return { ...f, from: '', to: '' };
  return { ...f, [key]: '' };
}
