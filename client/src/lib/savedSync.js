// Merkliste mit dem Konto abgleichen (wie lib/profile/sync.js für das Profil).
// Beim ersten Abgleich auf einem Gerät werden beide Listen vereinigt; danach gilt der zuletzt gespeicherte Stand.
import { MAX_SAVED, cleanup, parseSaved, readItems, serializeSaved, sortItems } from './saved.js';

export const SAVED_META_KEY = 'studenthub.saved.sync'; // { serverAt: ms | null, pending: boolean }

function readMeta(storage) {
  try {
    const meta = JSON.parse(storage.getItem(SAVED_META_KEY));
    return { serverAt: Number.isFinite(meta?.serverAt) ? meta.serverAt : null, pending: meta?.pending === true };
  } catch {
    return { serverAt: null, pending: false };
  }
}

const writeMeta = (storage, meta) => {
  try {
    storage.setItem(SAVED_META_KEY, JSON.stringify(meta));
  } catch {
    // beim nächsten Abgleich gilt der Stand des Servers
  }
};

export function clearSavedSyncMeta(storage) {
  try {
    storage.removeItem(SAVED_META_KEY);
  } catch {
    // nichts zu tun
  }
}

export async function pushSaved({ api, storage, today, items }) {
  const list = items || readItems(storage, today);
  writeMeta(storage, { ...readMeta(storage), pending: true });
  try {
    const res = await api.auth.putData('saved', JSON.parse(serializeSaved(list)));
    writeMeta(storage, { serverAt: res.updatedAt, pending: false });
    return { ok: true };
  } catch (err) {
    return { ok: false, status: err.status, error: err.message };
  }
}

// Gibt { changed: true, items } zurück, wenn die lokale Liste ersetzt werden soll (das Schreiben übernimmt der Aufrufer)
export async function pullSaved({ api, storage, today }) {
  const local = readItems(storage, today);
  const meta = readMeta(storage);
  let remote;
  try {
    remote = await api.auth.getData('saved');
  } catch (err) {
    return { ok: false, status: err.status, error: err.message };
  }
  const keepLocal = async () => ({ ...(local.length || remote?.data ? await pushSaved({ api, storage, today, items: local }) : { ok: true }), changed: false });
  if (!remote?.data) return keepLocal();
  if (meta.pending) return keepLocal();
  if (meta.serverAt !== null && remote.updatedAt === meta.serverAt) return { ok: true, changed: false };

  const remoteItems = cleanup(parseSaved(JSON.stringify(remote.data)), today);
  let items = remoteItems;
  if (meta.serverAt === null && local.length) {
    const seen = new Set(remoteItems.map((i) => i.id));
    items = sortItems([...remoteItems, ...local.filter((i) => !seen.has(i.id))]).slice(0, MAX_SAVED);
  }
  writeMeta(storage, { serverAt: remote.updatedAt, pending: false });
  const differs = JSON.stringify(items) !== JSON.stringify(local);
  if (meta.serverAt === null && items.length > remoteItems.length) {
    // Lokale Einträge kamen dazu: vereinigte Liste ins Konto zurückschreiben
    const pushed = await pushSaved({ api, storage, today, items });
    return { ...pushed, changed: differs, items };
  }
  return { ok: true, changed: differs, items };
}

