import { useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../lib/auth';
import { pullSaved, pushSaved } from '../lib/savedSync';
import { replaceSaved } from '../lib/useSaved';
import { todayIso } from '../lib/matching/dates';
import { EVENT_SAVED, EVENT_SYNCED, pullProfile, pushProfile } from '../lib/profile/sync';

// Unsichtbar: hält das Profil im Browser und im Konto gleich, solange man angemeldet ist.
export default function ProfileSync() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== 'user') return undefined;
    let storage;
    try {
      storage = window.localStorage;
    } catch {
      return undefined;
    }
    let cancelled = false;
    let timer = null;
    let applying = false; // eigenes Schreiben der Merkliste löst kein Hochladen aus
    let savedTimer = null;
    const announce = (detail) => window.dispatchEvent(new CustomEvent(EVENT_SYNCED, { detail }));

    pullProfile({ api, storage }).then((result) => {
      if (!cancelled) announce({ ...result, source: 'pull' });
    });

    pullSaved({ api, storage, today: todayIso() }).then((result) => {
      if (cancelled || !result.changed) return;
      applying = true;
      replaceSaved(result.items);
      applying = false;
    });

    const onSavedList = () => {
      if (applying) return;
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => pushSaved({ api, storage, today: todayIso() }), 800);
    };
    window.addEventListener('studenthub:saved', onSavedList);

    const onSaved = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const result = await pushProfile({ api, storage });
        if (!cancelled) announce({ ...result, source: 'push' });
      }, 600);
    };
    window.addEventListener(EVENT_SAVED, onSaved);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(savedTimer);
      window.removeEventListener(EVENT_SAVED, onSaved);
      window.removeEventListener('studenthub:saved', onSavedList);
    };
  }, [status]);

  return null;
}
