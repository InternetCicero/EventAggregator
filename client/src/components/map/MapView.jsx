import { useCallback, useEffect, useMemo, useState } from 'react';
import EventCard from '../EventCard';
import MapConsent from './MapConsent';
import { hasStoredConsent, revokeConsent, storeConsent } from '../../lib/geo/consent';
import { groupByCity } from '../../lib/geo/locate';

const REST = { online: 'online', unknown: 'ohne zuordenbaren Ort' };

// Karte plus Städteliste. `events` sind bereits gefiltert; cardProps geht an die Eventkarten.
export default function MapView({ events, cardProps }) {
  const [consent, setConsent] = useState(() => hasStoredConsent());
  const [OsmMap, setOsmMap] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [selection, setSelection] = useState(null); // { type: 'city' | 'online' | 'unknown', name }
  const groups = useMemo(() => groupByCity(events), [events]);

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

  const selectCity = useCallback((name) => setSelection({ type: 'city', name }), []);

  function accept(remember) {
    if (remember) storeConsent();
    setLoadError(false);
    setConsent(true);
  }

  function revoke() {
    revokeConsent();
    setConsent(false);
  }

  const selectedCity = selection?.type === 'city' ? selection.name : null;
  const shown =
    selection?.type === 'city'
      ? { title: selection.name, list: groups.cities.find((c) => c.city === selection.name)?.events || [] }
      : selection
        ? { title: REST[selection.type], list: groups[selection.type] }
        : null;

  return (
    <div className="map-view">
      <div className="map-layout">
        <div className="map-main">
          {!consent && <MapConsent onAccept={accept} />}
          {consent && loadError && (
            <p className="error">Die Karte lässt sich gerade nicht laden. Die Städteliste funktioniert weiterhin.</p>
          )}
          {consent && !loadError && !OsmMap && <p className="hint">Karte wird geladen …</p>}
          {consent && OsmMap && <OsmMap cities={groups.cities} selected={selectedCity} onSelect={selectCity} />}
          {consent && (
            <button type="button" className="link-button map-revoke" onClick={revoke}>
              Karte wieder ausblenden
            </button>
          )}
        </div>
        <ul className="city-list" aria-label="Städte">
          {groups.cities.map((c) => (
            <li key={c.city}>
              <button
                type="button"
                className={c.city === selectedCity ? 'city-button is-active' : 'city-button'}
                aria-pressed={c.city === selectedCity}
                onClick={() => selectCity(c.city)}
              >
                <span>{c.city}</span>
                <strong>{c.events.length}</strong>
              </button>
            </li>
          ))}
          {groups.cities.length === 0 && <li className="hint">Keine Städte in dieser Auswahl.</li>}
        </ul>
      </div>

      <div className="map-rest">
        {Object.entries(REST).map(([key, text]) => (
          <button
            key={key}
            type="button"
            className={selection?.type === key ? 'tag-toggle is-active' : 'tag-toggle'}
            aria-pressed={selection?.type === key}
            disabled={groups[key].length === 0}
            onClick={() => setSelection({ type: key })}
          >
            {groups[key].length} {text}
          </button>
        ))}
      </div>

      {shown ? (
        <section className="map-selection" aria-live="polite">
          <h2 className="day-heading">
            {shown.title} ({shown.list.length})
          </h2>
          <div className="event-grid">
            {shown.list.map((e) => (
              <EventCard key={e.id} event={e} {...cardProps} />
            ))}
          </div>
        </section>
      ) : (
        <p className="hint">Wählen Sie eine Stadt, um die Events dort zu sehen.</p>
      )}
    </div>
  );
}
