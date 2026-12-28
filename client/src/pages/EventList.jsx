import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import EventCard from '../components/EventCard';
import RecentEvents from '../components/RecentEvents';
import EventSearch from '../components/EventSearch';
import MapToggle from '../components/map/MapToggle';
import SectionTabs from '../components/SectionTabs';
import { EVENT_TABS } from '../lib/sections';
import { facetCounts, filterEvents, hasAnyFilter, toggleIn } from '../lib/eventFilters';
import { useEventFilters } from '../lib/useEventFilters';

// Kartenansicht samt Städtetabelle erst beim Öffnen laden
const MapShell = lazy(() => import('../components/map/MapShell'));

export default function EventList() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { filters, setFilters, reset, params, setParams } = useEventFilters();

  // Alle kommenden Events einmal laden, gefiltert wird im Browser (Zähler und Treffer sofort)
  useEffect(() => {
    api
      .getEvents()
      .then(setEvents)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const visible = useMemo(() => filterEvents(events, filters), [events, filters]);
  const facets = useMemo(() => facetCounts(events, filters), [events, filters]);
  const categoryList = useMemo(() => {
    const all = new Map();
    for (const e of events) if (e.category) all.set(e.category, (all.get(e.category) || 0) + 1);
    for (const c of filters.categories) if (!all.has(c)) all.set(c, 0);
    return [...all].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de')).map(([c]) => c);
  }, [events, filters.categories]);

  const selectedTags = filters.tags;
  const onToggleTag = (tag) => setFilters({ ...filters, tags: toggleIn(filters.tags, tag) });

  const isMap = params.get('ansicht') === 'karte';
  function toggleView() {
    const next = new URLSearchParams(params);
    if (isMap) next.delete('ansicht');
    else next.set('ansicht', 'karte');
    setParams(next);
    window.scrollTo(0, 0);
  }

  const groupedByDate = useMemo(() => {
    const groups = {};
    for (const e of visible) {
      const day = (e.start_date || '').slice(0, 10);
      if (!groups[day]) groups[day] = [];
      groups[day].push(e);
    }
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  const searchProps = {
    filters,
    onChange: setFilters,
    onReset: reset,
    facets,
    categoryList,
    resultCount: loading ? null : visible.length,
  };

  // Kartenansicht: vollflächig unter der Kopfzeile, Suche und Filter schweben in der Karte
  if (isMap) {
    return (
      <Suspense fallback={<p className="hint">Karte wird geladen …</p>}>
        {error ? (
          <p className="error">Fehler: {error}</p>
        ) : (
          <MapShell events={visible} loading={loading} searchProps={searchProps} onToggleView={toggleView} cardProps={{ selectedTags, onToggleTag }} />
        )}
      </Suspense>
    );
  }

  return (
    <div className="event-list-page">
      <SectionTabs tabs={EVENT_TABS} label="Events" />
      <EventSearch {...searchProps} />

      {error && <p className="error">Fehler: {error}</p>}
      {!loading && !error && visible.length === 0 && (
        <p className="hint">
          Keine Events gefunden.{' '}
          {hasAnyFilter(filters) && (
            <button type="button" className="link-button" onClick={reset}>
              Filter zurücksetzen
            </button>
          )}
        </p>
      )}

      <MapToggle isMap={false} onToggle={toggleView} />

      {groupedByDate.map(([day, dayEvents]) => (
        <section key={day} className="day-group">
          <h2 className="day-heading">
            {new Date(day).toLocaleDateString('de-DE', {
              weekday: 'long',
              day: '2-digit',
              month: 'long',
              year: 'numeric',
            })}
          </h2>
          <div className="event-grid">
            {dayEvents.map((e) => (
              <EventCard key={e.id} event={e} selectedTags={selectedTags} onToggleTag={onToggleTag} />
            ))}
          </div>
        </section>
      ))}

      <RecentEvents filters={filters} onToggleTag={onToggleTag} />
    </div>
  );
}
