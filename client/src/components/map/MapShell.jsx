import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './map.css';
import EventFilters from '../EventFilters';
import MapControls from './MapControls';
import MapDrawer from './MapDrawer';
import MapPlaceholder from './MapPlaceholder';
import MapToggle from './MapToggle';
import { hasStoredConsent, revokeConsent, storeConsent } from '../../lib/geo/consent';
import { DESKTOP_QUERY, insetsFor, snapHeights } from '../../lib/geo/drawer';
import { groupByCity } from '../../lib/geo/locate';

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
}

// Vollflächige Karte unter der Kopfzeile mit schwebenden Glas-Elementen (Spec 2026-12-07-karte-redesign).
// Die Seite selbst scrollt in dieser Ansicht nicht.
export default function MapShell({ events, loading, filterProps, onToggleView, cardProps }) {
  const shell = useRef(null);
  const mapApi = useRef(null);
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [consent, setConsent] = useState(() => hasStoredConsent());
  const [OsmMap, setOsmMap] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [selection, setSelection] = useState(null); // { type: 'city' | 'online' | 'unknown', name }
  const [snap, setSnap] = useState('peek');
  const [height, setHeight] = useState(() => window.innerHeight);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const groups = useMemo(() => groupByCity(events), [events]);

  // Höhe unter der Kopfzeile für die Kopfzeilenhöhe-Variable und die Rastpunkte der Schublade
  useEffect(() => {
    const header = document.querySelector('.app-header');
    const setVars = () => {
      document.documentElement.style.setProperty('--header-h', `${header ? header.offsetHeight : 0}px`);
      if (shell.current) setHeight(shell.current.clientHeight);
    };
    setVars();
    document.body.classList.add('map-open');
    window.scrollTo(0, 0);
    const ro = new ResizeObserver(setVars);
    if (header) ro.observe(header);
    ro.observe(document.documentElement);
    return () => {
      ro.disconnect();
      document.body.classList.remove('map-open');
    };
  }, []);

  // Leaflet erst nach der Einwilligung nachladen
  useEffect(() => {
    if (!consent) return undefined;
    let cancelled = false;
    import('./OsmMap')
      .then((m) => !cancelled && setOsmMap(() => m.default))
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
    };
  }, [consent]);

  const heights = useMemo(() => snapHeights(height), [height]);
  const sheetHeight = desktop ? 0 : heights[snap];
  const insets = useMemo(() => insetsFor({ desktop, sheetHeight }), [desktop, sheetHeight]);

  const selectCity = useCallback(
    (name) => {
      setSelection({ type: 'city', name });
      // am Handy die Schublade auf halbe Höhe, damit die Events der Stadt sichtbar sind
      if (!desktop) setSnap((s) => (s === 'peek' ? 'half' : s));
      mapApi.current?.flyToCity(name);
    },
    [desktop],
  );

  function selectRest(type) {
    setSelection({ type });
    if (!desktop) setSnap((s) => (s === 'peek' ? 'half' : s));
  }

  function accept(remember) {
    if (remember) storeConsent();
    setLoadError(false);
    setConsent(true);
  }

  function revoke() {
    revokeConsent();
    setConsent(false);
    setOsmMap(null);
  }

  const selectedCity = selection?.type === 'city' ? selection.name : null;
  const { filters, selectedTags } = filterProps;
  const activeFilters = [filters.category, filters.format, filters.ort, filters.from || filters.to, ...selectedTags].filter(Boolean).length;
  const mapReady = consent && OsmMap && !loadError;

  return (
    <div ref={shell} className="map-shell" style={{ '--sheet-h': `${sheetHeight}px` }}>
      <div className="map-stage">
        {!consent && <MapPlaceholder onAccept={accept} />}
        {consent && loadError && <p className="map-error">Die Karte lässt sich gerade nicht laden. Die Städteliste funktioniert weiterhin.</p>}
        {consent && !loadError && !OsmMap && <p className="map-loading">Karte wird geladen …</p>}
        {mapReady && <OsmMap ref={mapApi} cities={groups.cities} selected={selectedCity} onSelect={selectCity} insets={insets} />}
      </div>

      <div className="map-search glass">
        <div className="map-search-row">
          <input
            type="search"
            aria-label="Suche nach Titel, Ort, Beschreibung"
            placeholder="Suche nach Titel, Ort, Beschreibung…"
            value={filters.search}
            onChange={(e) => filterProps.onChange({ ...filters, search: e.target.value })}
          />
          <button type="button" className="map-filter-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
            Filter{activeFilters > 0 && <span className="filter-count">{activeFilters}</span>}
          </button>
        </div>
        {filtersOpen && <EventFilters {...filterProps} hideSearch resultCount={loading ? null : events.length} />}
        {!filtersOpen && <p className="map-search-count">{loading ? 'Lädt…' : `${events.length} Events`}</p>}
      </div>

      <MapControls api={mapApi} disabled={!mapReady} />

      <MapDrawer
        desktop={desktop}
        groups={groups}
        selection={selection}
        onCity={selectCity}
        onRest={selectRest}
        onBack={() => setSelection(null)}
        cardProps={cardProps}
        snap={snap}
        onSnap={setSnap}
        heights={heights}
        loading={loading}
        onRevoke={consent ? revoke : null}
      />

      <MapToggle isMap onToggle={onToggleView} />

      {consent && (
        <p className="map-attribution glass">
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>-Mitwirkende ·{' '}
          <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Kartenfehler melden</a>
        </p>
      )}
    </div>
  );
}
