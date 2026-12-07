// Merkliste: gemerkte Events liegen nur im localStorage dieses Browsers (Spec 2026-12-07-arbeitsstil-check, Teil B).
// Gespeichert werden Event-Nummer und ein kleiner Auszug, nie etwas an den Server. Reine Funktionen ohne DOM;
// der Speicher wird übergeben, damit sich alles ohne Browser testen lässt.
import { dayOf, daysBetween } from './matching/dates.js';

export const SAVED_KEY = 'studenthub.saved';
export const SAVED_VERSION = 1;
export const MAX_SAVED = 200;
export const KEEP_DAYS_AFTER_END = 14;

const clip = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// Auszug eines Events, der gespeichert wird; null, wenn Nummer oder Titel fehlen
export function snapshot(event, now = new Date()) {
  const id = Number(event?.id);
  const title = clip(event?.title, 200);
  if (!Number.isInteger(id) || id <= 0 || !title) return null;
  return {
    id,
    title,
    category: clip(event.category, 80),
    format: ['online', 'onsite', 'hybrid'].includes(event.format) ? event.format : null,
    start_date: clip(event.start_date, 32),
    end_date: clip(event.end_date, 32) || null,
    location: clip(event.location, 200),
    url: typeof event.url === 'string' && /^https:\/\/\S+$/.test(event.url) ? event.url.slice(0, 500) : null,
    source: clip(event.source, 80),
    description: clip(event.description, 600),
    savedAt: now.toISOString().slice(0, 10),
  };
}

// Liest eine Liste aus beliebigem Text; Unbrauchbares wird verworfen, doppelte Nummern gekürzt
export function parseSaved(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  const list = Array.isArray(data) ? data : data && data.version === SAVED_VERSION && Array.isArray(data.items) ? data.items : [];
  const seen = new Set();
  const items = [];
  for (const entry of list) {
    const item = snapshot(entry);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push({ ...item, savedAt: clip(entry.savedAt, 10) || item.savedAt });
    if (items.length === MAX_SAVED) break;
  }
  return items;
}

export function serializeSaved(items) {
  return JSON.stringify({ version: SAVED_VERSION, items });
}

// Letzter Tag des Events (Ende, sonst Start) im Format JJJJ-MM-TT
export function lastDay(item) {
  return dayOf(item.end_date) || dayOf(item.start_date);
}

export function isPast(item, today) {
  const day = lastDay(item);
  return Boolean(day) && day < today;
}

// 14 Tage nach dem Ende fliegt ein Event aus der Liste; der 14. Tag zählt noch dazu
export function isExpired(item, today, keepDays = KEEP_DAYS_AFTER_END) {
  const day = lastDay(item);
  return Boolean(day) && daysBetween(day, today) > keepDays;
}

export function cleanup(items, today) {
  return items.filter((i) => !isExpired(i, today));
}

export function sortItems(items) {
  return [...items].sort((a, b) => (a.start_date || '').localeCompare(b.start_date || '') || a.id - b.id);
}

export function hasItem(items, id) {
  return items.some((i) => i.id === Number(id));
}

// { items, ok, reason }: ok false mit reason "limit" bei voller Liste, "invalid" ohne Nummer/Titel
export function addItem(items, event, now = new Date()) {
  const item = snapshot(event, now);
  if (!item) return { items, ok: false, reason: 'invalid' };
  if (hasItem(items, item.id)) return { items, ok: true, reason: 'exists' };
  if (items.length >= MAX_SAVED) return { items, ok: false, reason: 'limit' };
  return { items: [...items, item], ok: true, reason: 'added' };
}

export function removeItem(items, id) {
  return items.filter((i) => i.id !== Number(id));
}

// Lesen/Schreiben mit übergebenem Speicher; wirft nie
export function readItems(storage, today) {
  try {
    return cleanup(parseSaved(storage.getItem(SAVED_KEY)), today);
  } catch {
    return [];
  }
}

export function writeItems(storage, items) {
  try {
    storage.setItem(SAVED_KEY, serializeSaved(items));
    return true;
  } catch {
    return false;
  }
}
