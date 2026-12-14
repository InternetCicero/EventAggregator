// Zusagen und "war dabei" mit Konto (Spec 2026-12-14-teilnahme-xp). Ein gemeinsamer Zustand für alle Karten und Seiten.
// Ohne Konto wird nichts geladen und nichts an den Server geschickt.
import { useEffect, useSyncExternalStore } from 'react';
import { api } from '../api';
import { useAuth } from './auth';
import { loadProfile, saveProfile } from './matching/profile.js';
import { tickLinkedSteps } from './profile/linkedSteps.js';

let state = { loaded: false, loading: false, items: [], stats: null };
const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export async function loadAttendance(force = false) {
  if (state.loading || (state.loaded && !force)) return;
  set({ loading: true });
  try {
    const [list, stats] = await Promise.all([api.auth.attendance(), api.auth.stats()]);
    set({ items: list.items, stats, loaded: true, loading: false });
  } catch {
    set({ loading: false });
  }
}

export function resetAttendance() {
  state = { loaded: false, loading: false, items: [], stats: null };
  listeners.forEach((l) => l());
}

function tickProfile(eventId) {
  try {
    const storage = window.localStorage;
    const { profile, changed } = tickLinkedSteps(loadProfile(storage), eventId);
    if (changed) saveProfile(storage, profile);
    return changed;
  } catch {
    return 0;
  }
}

// Gibt { awarded, ticked } zurück; wirft bei Regelverstoß mit der Meldung des Servers
export async function setAttendance(event, status, proof) {
  const res = await api.auth.setAttendance(event.id, { status, ...(proof ? { proof } : {}) });
  await loadAttendance(true);
  return { awarded: res.awarded, ticked: status === 'attended' ? tickProfile(event.id) : 0 };
}

export async function clearAttendance(eventId) {
  await api.auth.removeAttendance(eventId);
  await loadAttendance(true);
}

export function useAttendance() {
  const { status } = useAuth();
  useEffect(() => {
    if (status === 'user') loadAttendance();
    else if (status === 'anon' || status === 'off') resetAttendance();
  }, [status]);
  const snap = useSyncExternalStore(subscribe, () => state);
  return { ...snap, enabled: status === 'user', accountsOn: status === 'user' || status === 'anon' };
}
