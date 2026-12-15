import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../lib/auth';
import { filterByTags } from '../lib/tagFilter';
import EventCard from './EventCard';

const DAYS = 14;

// Beendete Events der letzten 14 Tage am Ende der Liste, damit sich eine Teilnahme nachträglich eintragen lässt.
// Wird erst beim Aufklappen geladen; Suche, Kategorie, Format und Tags der Übersicht gelten auch hier.
export default function RecentEvents({ filters, selectedTags, onToggleTag }) {
  const { status } = useAuth();
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);
  const { search, category, format } = filters;

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setError(null);
    api
      .getRecentEvents({ days: DAYS, search, category, format })
      .then((e) => alive && setEvents(e))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [open, search, category, format]);

  const visible = useMemo(() => (events ? filterByTags(events, selectedTags) : []), [events, selectedTags]);

  return (
    <section className="recent-events" aria-labelledby="recent-events-title">
      <h2 className="day-heading" id="recent-events-title">
        Vergangene Events
      </h2>
      <p className="hint">
        Beendete Events der letzten {DAYS} Tage.{' '}
        {status === 'user' ? 'Warst du dabei? Trage deine Teilnahme hier nach.' : 'Mit Konto kannst du hier Teilnahmen nachtragen.'}
      </p>
      <button type="button" className="btn-ghost" aria-expanded={open} aria-controls="recent-events-list" onClick={() => setOpen(!open)}>
        {open ? 'Vergangene Events ausblenden' : `Vergangene Events anzeigen (${DAYS} Tage)`}
      </button>
      {open && (
        <div id="recent-events-list">
          {error && <p className="error">Fehler: {error}</p>}
          {!error && events === null && <p className="hint">Wird geladen …</p>}
          {!error && events && visible.length === 0 && <p className="hint">In den letzten {DAYS} Tagen sind keine Events zu den gewählten Filtern vorbei gegangen.</p>}
          <div className="event-grid">
            {visible.map((e) => (
              <EventCard key={e.id} event={e} selectedTags={selectedTags} onToggleTag={onToggleTag} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
