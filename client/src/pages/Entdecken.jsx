import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import EventCard from '../components/EventCard';
import JobCard from '../components/JobCard';
import SectionTabs from '../components/SectionTabs';
import { DISCOVER_TABS } from '../lib/sections';
import { rankEvents } from '../lib/matching';
import { todayIso } from '../lib/matching/dates';
import { isActive, loadProfile } from '../lib/matching/profile';

const SHORT = 6; // Einträge je Art in der Ansicht "Alle"
const CHIPS = [['alle', 'Alle'], ['events', 'Events'], ['jobs', 'Jobs']];

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Ein Feed für Events und Jobs, nach Passung zum eigenen Profil sortiert (Vision Abschnitt 5). Das Profil bleibt im Browser.
export default function Entdecken() {
  const [events, setEvents] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chip, setChip] = useState('alle');
  const [profile] = useState(() => loadProfile(browserStorage()));

  useEffect(() => {
    Promise.all([api.getEvents({}), api.getJobs({}), api.getJobsMeta().catch(() => null)])
      .then(([e, j, m]) => {
        setEvents(e);
        setJobs(j);
        setMeta(m);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const active = isActive(profile);
  const ordered = useMemo(() => {
    if (!active) return events.map((item) => ({ item, reasons: [] }));
    const r = rankEvents(events, profile, { today: todayIso() });
    const ranked = [...r.top, ...r.maybe];
    const ids = new Set(ranked.map((x) => x.item.id));
    return [...ranked, ...events.filter((e) => !ids.has(e.id)).map((item) => ({ item, reasons: [] }))];
  }, [events, profile, active]);

  const limit = (list) => (chip === 'alle' ? list.slice(0, SHORT) : list);
  const showEvents = chip !== 'jobs';
  const showJobs = chip !== 'events';

  return (
    <div className="event-list-page">
      <SectionTabs tabs={DISCOVER_TABS} label="Entdecken" />
      <div className="page-intro">
        <h1>Entdecken</h1>
        <p className="hint">
          {active ? 'Nach Passung zu deinem Profil sortiert.' : <>Zeitlich sortiert. <Link to="/profil">Profil anlegen</Link>, dann sortieren wir nach Passung.</>}
        </p>
      </div>
      <div className="material-filter" role="group" aria-label="Art">
        {CHIPS.map(([key, text]) => (
          <button key={key} type="button" className={`btn-ghost${chip === key ? ' is-active' : ''}`} aria-pressed={chip === key} onClick={() => setChip(key)}>
            {text}
          </button>
        ))}
      </div>
      {loading && <p className="hint">Lade …</p>}
      {error && <p className="error">Fehler: {error}</p>}
      {!loading && !error && showEvents && (
        <section className="for-you-group">
          <h2 className="day-heading">Events</h2>
          {ordered.length === 0 && <p className="hint">Gerade keine kommenden Events.</p>}
          <div className="event-grid">
            {limit(ordered).map((r) => (
              <EventCard key={r.item.id} event={r.item} reasons={r.reasons} />
            ))}
          </div>
          {chip === 'alle' && ordered.length > SHORT && (
            <p className="hint">
              <button type="button" className="link-button" onClick={() => setChip('events')}>
                Alle {ordered.length} Events zeigen
              </button>
            </p>
          )}
        </section>
      )}
      {!loading && !error && showJobs && (
        <section className="for-you-group">
          <h2 className="day-heading">Jobs & Praktika</h2>
          {jobs.length === 0 && (
            <p className="hint">
              Noch keine Stellen. <Link to="/jobs/einreichen">Eine einreichen</Link>
            </p>
          )}
          <div className="event-grid">
            {limit(jobs).map((job) => (
              <JobCard key={job.id} job={job} meta={meta} />
            ))}
          </div>
          {chip === 'alle' && jobs.length > SHORT && (
            <p className="hint">
              <button type="button" className="link-button" onClick={() => setChip('jobs')}>
                Alle {jobs.length} Stellen zeigen
              </button>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
