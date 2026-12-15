import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import EventCard from '../components/EventCard';
import RecentEvents from '../components/RecentEvents';
import EventFilters from '../components/EventFilters';
import MapToggle from '../components/map/MapToggle';
import SectionTabs from '../components/SectionTabs';
import { EVENT_TABS } from '../lib/sections';
import { emptyEventFilters } from '../lib/eventFilters';
import { countTags, filterByTags, readTags, toggleTag, writeTags } from '../lib/tagFilter';

// Kartenansicht samt Städtetabelle erst beim Öffnen laden
const MapShell = lazy(() => import('../components/map/MapShell'));

export default function EventList() {
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [formats, setFormats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState(emptyEventFilters);

  // Gewählte Tags stehen in der Adresse (teilbar, "Zurück" funktioniert) und werden im Browser
  // gefiltert; der Server liefert die Events nach den übrigen Filtern.
  const [searchParams, setSearchParams] = useSearchParams();
  const tagKey = readTags(searchParams).join('\n');
  const selectedTags = useMemo(() => (tagKey ? tagKey.split('\n') : []), [tagKey]);
  const setTags = (tags) => setSearchParams(writeTags(searchParams, tags));
  const onToggleTag = (tag) => setTags(toggleTag(selectedTags, tag));
  // Ansicht (Liste oder Karte) steht ebenfalls in der Adresse; die Filter bleiben beim Wechsel erhalten.
  const isMap = searchParams.get('ansicht') === 'karte';
  function toggleView() {
    const next = new URLSearchParams(searchParams);
    if (isMap) next.delete('ansicht');
    else next.set('ansicht', 'karte');
    setSearchParams(next);
    window.scrollTo(0, 0);
  }
  function resetAll() {
    setFilters(emptyEventFilters);
    if (selectedTags.length) setTags([]);
  }

  useEffect(() => {
    api.getCategories().then(setCategories).catch(() => {});
    api.getFormats().then(setFormats).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .getEvents(filters)
      .then(setEvents)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [filters]);

  const tagCounts = useMemo(() => countTags(events), [events]);
  const visible = useMemo(() => filterByTags(events, selectedTags), [events, selectedTags]);

  const groupedByDate = useMemo(() => {
    const groups = {};
    for (const e of visible) {
      const day = (e.start_date || '').slice(0, 10);
      if (!groups[day]) groups[day] = [];
      groups[day].push(e);
    }
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  const filterProps = {
    filters,
    onChange: setFilters,
    categories,
    formats,
    tagCounts,
    selectedTags,
    onToggleTag,
    onReset: resetAll,
  };

  // Kartenansicht: vollflächig unter der Kopfzeile, die Filter stecken in der Karte
  if (isMap) {
    return (
      <Suspense fallback={<p className="hint">Karte wird geladen …</p>}>
        {error ? (
          <p className="error">Fehler: {error}</p>
        ) : (
          <MapShell events={visible} loading={loading} filterProps={filterProps} onToggleView={toggleView} cardProps={{ selectedTags, onToggleTag }} />
        )}
      </Suspense>
    );
  }

  return (
    <div className="event-list-page">
      <SectionTabs tabs={EVENT_TABS} label="Events" />
      <EventFilters {...filterProps} resultCount={loading ? null : visible.length} />

      {error && <p className="error">Fehler: {error}</p>}
      {!loading && !error && visible.length === 0 && (
        <p className="hint">
          Keine Events gefunden.{' '}
          {(Object.values(filters).some(Boolean) || selectedTags.length > 0) && (
            <button type="button" className="link-button" onClick={resetAll}>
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

      <RecentEvents filters={filters} selectedTags={selectedTags} onToggleTag={onToggleTag} />
    </div>
  );
}
