// Konto-Zustand für die ganze Seite. "off": der Server hat Konten nicht eingeschaltet, dann zeigt die Oberfläche nichts davon.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api';

const AuthContext = createContext({ status: 'off', user: null, refresh: async () => {}, setAnonymous: () => {} });

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null });

  const refresh = useCallback(async () => {
    let linkedin = false; // „Mit LinkedIn anmelden“ ist auf dem Server eingerichtet
    try {
      const health = await api.getHealth();
      if (!health.accounts) return setState({ status: 'off', user: null });
      linkedin = health.linkedin === true;
    } catch {
      return setState({ status: 'off', user: null });
    }
    try {
      setState({ status: 'user', user: await api.auth.me(), linkedin });
    } catch (err) {
      setState({ status: err.status === 401 ? 'anon' : 'off', user: null, linkedin });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ ...state, refresh, setAnonymous: () => setState({ status: 'anon', user: null }) }),
    [state, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
