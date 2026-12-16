// Profil mit dem Konto abgleichen: Wer angemeldet ist, muss das Profil auf einem neuen Gerät nicht neu anlegen.
// Das Profil liegt weiter im Browser (localStorage); mit Konto wird es nach jedem Speichern zusätzlich verschlüsselt
// im Konto abgelegt (Server: server/src/routes/userData.js) und beim Anmelden von dort geholt.
// storage und api werden übergeben, damit sich alles ohne Browser testen lässt.
import { hasContent, loadProfile, saveProfile } from '../matching/profile.js';

export const META_KEY = 'studenthub.profile.sync'; // { serverAt: ms | null, pending: boolean }
export const EVENT_SAVED = 'studenthub:profile-saved';
export const EVENT_SYNCED = 'studenthub:profile-synced';

function readMeta(storage) {
  try {
    const meta = JSON.parse(storage.getItem(META_KEY));
    return { serverAt: Number.isFinite(meta?.serverAt) ? meta.serverAt : null, pending: meta?.pending === true };
  } catch {
    return { serverAt: null, pending: false };
  }
}

function writeMeta(storage, meta) {
  try {
    storage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Ohne Speicher gilt beim nächsten Laden der Stand des Servers; schlimmstenfalls wird einmal zu viel abgeglichen
  }
}

export function clearSyncMeta(storage) {
  try {
    storage.removeItem(META_KEY);
  } catch {
    // nichts zu tun
  }
}

// Lokales Profil ins Konto schreiben. "pending" bleibt gesetzt, bis der Server es bestätigt hat.
export async function pushProfile({ api, storage }) {
  const profile = loadProfile(storage);
  if (!hasContent(profile)) return { ok: true, skipped: true };
  writeMeta(storage, { ...readMeta(storage), pending: true });
  try {
    const res = await api.auth.putData('profile', profile);
    writeMeta(storage, { serverAt: res.updatedAt, pending: false });
    return { ok: true };
  } catch (err) {
    return { ok: false, status: err.status, error: err.message };
  }
}

// Beim Anmelden und beim Öffnen der Seite: Stand des Kontos holen oder das lokale Profil hochladen.
// Gibt { changed: true, profile } zurück, wenn das lokale Profil durch das aus dem Konto ersetzt wurde.
export async function pullProfile({ api, storage, options }) {
  const local = loadProfile(storage, options);
  const meta = readMeta(storage);
  let remote;
  try {
    remote = await api.auth.getData('profile');
  } catch (err) {
    return { ok: false, status: err.status, error: err.message };
  }

  const keepLocal = async () => ({ ...(await pushProfile({ api, storage })), changed: false });
  if (!remote?.data) return keepLocal();
  if (hasContent(local) && meta.pending) return keepLocal(); // noch nicht hochgeladene Änderung geht vor

  const serverChanged = meta.serverAt === null || remote.updatedAt !== meta.serverAt;
  if (!serverChanged) return { ok: true, changed: false };

  // Erster Abgleich auf diesem Gerät mit Profil auf beiden Seiten: das jüngere (Tag der letzten Änderung) gewinnt
  if (hasContent(local) && meta.serverAt === null && String(local.updatedAt || '') > String(remote.data.updatedAt || '')) return keepLocal();

  const stored = saveProfile(storage, remote.data, { ...options, today: remote.data.updatedAt || undefined, silent: true });
  if (!stored) return { ok: false, error: 'Speicher nicht verfügbar' };
  writeMeta(storage, { serverAt: remote.updatedAt, pending: false });
  return { ok: true, changed: true, profile: stored };
}

// Profil im Konto löschen (zusammen mit "Profil löschen"), sonst käme es beim nächsten Abgleich zurück
export async function deleteRemoteProfile({ api, storage }) {
  clearSyncMeta(storage);
  try {
    await api.auth.removeData('profile');
    return { ok: true };
  } catch (err) {
    return { ok: false, status: err.status, error: err.message };
  }
}

