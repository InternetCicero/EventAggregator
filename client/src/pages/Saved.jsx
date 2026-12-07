import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import EventCard from '../components/EventCard';
import SectionTabs from '../components/SectionTabs';
import { downloadIcs, countExportable } from '../lib/ics';
import { todayIso } from '../lib/matching/dates';
import { isPast, sortItems } from '../lib/saved';
import { EVENT_TABS } from '../lib/sections';
import { clearSaved, pruneSaved, useSavedItems } from '../lib/useSaved';

// Merkliste: gemerkte Events nach Datum, aktuelle Daten aus der Event-Liste, sonst der gespeicherte Auszug
export default function Saved() {
  const items = useSavedItems();
  const [current, setCurrent] = useState(null); // aktuelle Events oder false bei Fehler
  const [confirmClear, setConfirmClear] = useState(false);
  const today = todayIso();

  useEffect(() => {
    pruneSaved();
    let cancelled = false;
    api
      .getEvents({})
      .then((list) => !cancelled && setCurrent(list))
      .catch(() => !cancelled && setCurrent(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(() => {
    const byId = new Map(Array.isArray(current) ? current.map((e) => [e.id, e]) : []);
    return sortItems(items).map((item) => {
      const fresh = byId.get(item.id);
      const past = isPast(item, today);
      const gone = Array.isArray(current) && !fresh && !past;
      const event = fresh ? { ...item, ...fresh } : { ...item, tags: [] };
      return { event, past, note: gone ? 'Nicht mehr in der Event-Liste (abgesagt oder entfernt).' : null };
    });
  }, [items, current, today]);

  const upcoming = rows.filter((r) => !r.past);
  const past = rows.filter((r) => r.past);
  const exportable = countExportable(rows.map((r) => r.event));

  return (
    <div className="saved-page">
      <SectionTabs tabs={EVENT_TABS} label="Events" />
      <div className="section-header">
        <h1>Merkliste</h1>
        {items.length > 0 && (
          <div className="saved-actions">
            <button type="button" disabled={exportable === 0} onClick={() => downloadIcs(rows.map((r) => r.event))}>
              Alle in Kalender ({exportable})
            </button>
            {confirmClear ? (
              <>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    clearSaved();
                    setConfirmClear(false);
                  }}
                >
                  Wirklich alle entfernen
                </button>
                <button type="button" className="btn-ghost" onClick={() => setConfirmClear(false)}>
                  Abbrechen
                </button>
              </>
            ) : (
              <button type="button" className="btn-ghost" onClick={() => setConfirmClear(true)}>
                Alle entfernen
              </button>
            )}
          </div>
        )}
      </div>
      <p className="hint">
        Die Merkliste liegt nur in diesem Browser und wird nicht an uns übertragen. Wechseln Sie den Browser oder löschen Sie die
        Website-Daten, ist sie weg. Vergangene Events verschwinden 14 Tage nach dem Ende.
      </p>

      {items.length === 0 ? (
        <p className="saved-empty">
          Noch nichts gemerkt. Tippen Sie bei einem Event auf den Stern, dann steht es hier.{' '}
          <Link to="/">Zu allen Events</Link>
        </p>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className="day-group">
              <h2 className="day-heading">Anstehend ({upcoming.length})</h2>
              <div className="event-grid">
                {upcoming.map((r) => (
                  <EventCard key={r.event.id} event={r.event} note={r.note} />
                ))}
              </div>
            </section>
          )}
          {past.length > 0 && (
            <section className="day-group">
              <h2 className="day-heading">Vergangen ({past.length})</h2>
              <div className="event-grid">
                {past.map((r) => (
                  <EventCard key={r.event.id} event={r.event} note="Schon vorbei." />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
