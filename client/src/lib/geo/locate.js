// Ortstext eines Events in Städte der Tabelle übersetzen (Spec 2026-12-05-event-karte).
// Rein und ohne Netzwerk: Ortstexte werden an niemanden geschickt.
import { CITIES } from './cities.js';

const ONLINE = /online|virtual|virtuell|zoom|webinar/i;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Längste Schreibweisen zuerst, damit "Garching bei München" nicht auch als "München" zählt.
const PATTERNS = CITIES.flatMap((c) => c.aliases.map((alias) => ({ name: c.name, alias })))
  .sort((a, b) => b.alias.length - a.alias.length)
  .map(({ name, alias }) => ({ name, re: new RegExp(`(?<![\\p{L}])${escape(alias)}(?![\\p{L}])`, 'giu') }));

export function findCities(text) {
  let rest = String(text || '').normalize('NFC');
  const found = new Set();
  for (const { name, re } of PATTERNS) {
    const next = rest.replace(re, ' ');
    if (next !== rest) {
      found.add(name);
      rest = next;
    }
  }
  return [...found];
}

// Ein Event gehört zu Städten, ist online oder hat keinen zuordenbaren Ort. Nennt der Text
// Städte, zählen diese (auch bei "Berlin, Düsseldorf, Online").
export function locate(event) {
  const cities = findCities(event.location);
  if (cities.length) return { cities, online: false, unknown: false };
  const online = event.format === 'online' || ONLINE.test(event.location || '');
  return { cities: [], online, unknown: !online };
}

// { cities: [{ city, events }] nach Anzahl, online: [...], unknown: [...] }
export function groupByCity(events) {
  const byCity = new Map();
  const online = [];
  const unknown = [];
  for (const e of events) {
    const place = locate(e);
    if (place.online) online.push(e);
    if (place.unknown) unknown.push(e);
    for (const name of place.cities) {
      if (!byCity.has(name)) byCity.set(name, []);
      byCity.get(name).push(e);
    }
  }
  const cities = [...byCity]
    .map(([city, list]) => ({ city, events: list }))
    .sort((a, b) => b.events.length - a.events.length || a.city.localeCompare(b.city, 'de'));
  return { cities, online, unknown };
}
