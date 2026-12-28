import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { emptyEventFilters, readFilters, writeFilters } from './eventFilters';

// Filterzustand liegt in der Adresse: teilbar, "Zurück" funktioniert, Ansicht (Karte/Liste) bleibt erhalten.
export function useEventFilters() {
  const [params, setParams] = useSearchParams();
  const key = params.toString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const filters = useMemo(() => readFilters(params), [key]);

  const setFilters = useCallback(
    (next) => {
      // Tippen in der Suche ersetzt den Verlaufseintrag, alles andere legt einen neuen an
      const onlySearch = JSON.stringify({ ...next, search: '' }) === JSON.stringify({ ...filters, search: '' });
      setParams(writeFilters(params, next), { replace: onlySearch });
    },
    [filters, params, setParams],
  );
  const reset = useCallback(() => setFilters(emptyEventFilters), [setFilters]);
  return { filters, setFilters, reset, params, setParams };
}
