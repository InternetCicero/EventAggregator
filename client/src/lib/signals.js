// Erfahrungssignal aus dem Konto (Stufe H): Level, abgeschlossene Projekte, Empfehlungen. Ohne Konto null, nichts geht an den Server.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from './auth';

export function useSignals() {
  const { status } = useAuth();
  const [signals, setSignals] = useState(null);
  useEffect(() => {
    if (status !== 'user') return undefined;
    let live = true;
    api.auth.signals().then((s) => live && setSignals(s)).catch(() => {});
    return () => {
      live = false;
    };
  }, [status]);
  return status === 'user' ? signals : null;
}
