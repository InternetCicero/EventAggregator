import { useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../lib/auth';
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
    const announce = (detail) => window.dispatchEvent(new CustomEvent(EVENT_SYNCED, { detail }));

    pullProfile({ api, storage }).then((result) => {
      if (!cancelled) announce({ ...result, source: 'pull' });
    });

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
      window.removeEventListener(EVENT_SAVED, onSaved);
    };
  }, [status]);

  return null;
}
