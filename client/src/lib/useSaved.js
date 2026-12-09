// Anbindung der Merkliste an React: ein gemeinsamer Zustand für alle Karten, Reiter und Seiten,
// auch über Tabs hinweg (storage-Ereignis). Bei gesperrtem Speicher gilt die Liste bis zum Schließen.
import { useSyncExternalStore } from 'react';
import { todayIso } from './matching/dates.js';
import { SAVED_KEY, addItem, cleanup, parseSaved, readItems, removeItem, hasItem, writeItems } from './saved.js';

const CHANGED = 'studenthub:saved';
export const SAVED_MESSAGE = 'studenthub:saved-message';

let memory = []; // Rückfall bei gesperrtem Speicher
let blocked = false;
let cache = { raw: undefined, items: [] };

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function snapshotNow() {
  const storage = browserStorage();
  if (!storage) {
    blocked = true;
    return memory;
  }
  let raw;
  try {
    raw = storage.getItem(SAVED_KEY);
  } catch {
    blocked = true;
    return memory;
  }
  if (blocked && raw === null) return memory; // Schreiben scheiterte: Arbeitskopie im Speicher behalten
  if (raw === cache.raw) return cache.items;
  cache = { raw, items: cleanup(parseSaved(raw), todayIso()) };
  return cache.items;
}

function emit(kind) {
  window.dispatchEvent(new Event(CHANGED));
  if (kind) window.dispatchEvent(new CustomEvent(SAVED_MESSAGE, { detail: { kind } }));
}

function commit(items) {
  const storage = browserStorage();
  if (storage && writeItems(storage, items)) {
    blocked = false;
    memory = items;
    return true;
  }
  blocked = true;
  memory = items;
  return false;
}

function subscribe(callback) {
  const onStorage = (e) => (e.key === null || e.key === SAVED_KEY) && callback();
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGED, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGED, callback);
  };
}

export function useSavedItems() {
  return useSyncExternalStore(subscribe, snapshotNow, () => []);
}

export function useSavedCount() {
  return useSavedItems().length;
}

// Merkt oder entmerkt; meldet Grenzen und gesperrten Speicher über eine Nachricht
export function toggleSaved(event) {
  const current = snapshotNow();
  if (hasItem(current, event.id)) {
    const ok = commit(removeItem(current, event.id));
    emit(ok ? null : 'blocked');
    return false;
  }
  const result = addItem(current, event);
  if (!result.ok) {
    emit(result.reason === 'limit' ? 'limit' : null);
    return false;
  }
  const ok = commit(result.items);
  emit(ok ? null : 'blocked');
  return true;
}

// Merkliste ersetzen (z. B. beim Laden aus dem Konto); bereinigt wie beim Lesen
export function replaceSaved(items) {
  const ok = commit(cleanup(items, todayIso()));
  emit(ok ? null : 'blocked');
  return ok;
}

export function clearSaved() {
  const ok = commit([]);
  emit(ok ? null : 'blocked');
}

// Abgelaufene Einträge endgültig aus dem Speicher entfernen (beim Öffnen der Merkliste)
export function pruneSaved() {
  const storage = browserStorage();
  if (!storage) return;
  const stored = readItems({ getItem: () => storage.getItem(SAVED_KEY) }, '0000-00-00');
  const kept = cleanup(stored, todayIso());
  if (kept.length !== stored.length) {
    commit(kept);
    emit(null);
  }
}

export function isStorageBlocked() {
  return blocked;
}
