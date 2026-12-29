import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import EventCard from '../components/EventCard';
import JobCard from '../components/JobCard';
import SectionTabs from '../components/SectionTabs';
import { DISCOVER_TABS } from '../lib/sections';
import { TYPES } from '../lib/check/types';
import { rankEvents, rankJobs } from '../lib/matching';
import { useSignals } from '../lib/signals';
import { useAuth } from '../lib/auth';
import JobTeasers from '../components/JobTeasers';
import { todayIso } from '../lib/matching/dates';
import { isActive, loadProfile } from '../lib/matching/profile';
import { goalProgress } from '../lib/profile/goalProgress';

const SHORT = 6; // Einträge je Art in der Ansicht "Alle"
const CHIPS = [['alle', 'Alle'], ['events', 'Events'], ['jobs', 'Jobs']];

// Schon der Zugriff auf window.localStorage kann werfen (z. B. gesperrte Website-Daten)
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function ProfileSummary({ profile }) {
  const style = profile.style ? TYPES.find((t) => t.id === profile.style.type) : null;
  const parts = [
    profile.categories.join(', '),
    profile.keywords.map((k) => `„${k}“`).join(', '),
    [profile.cities.primary, profile.cities.secondary].filter(Boolean).join(' / '),
    `nächste ${profile.horizonDays} Tage`,
  ].filter(Boolean);
  return (
    <div className="profile-summary">
      <p>
        <strong>Dein Profil:</strong> {parts.join(' · ')}
      </p>
      {style && (
        <p className="profile-type">
          <strong>Dein Typ: {style.name}</strong> <span className="hint">{style.tagline}</span>{' '}
          <Link to="/fuer-dich/check">Check wiederholen</Link>
        </p>
      )}
      <Link className="link-btn" to="/profil">
        Profil bearbeiten
      </Link>
    </div>
  );
}

function ResultGroup({ title, results, total }) {
  if (!results.length) return null;
  return (
    <section className="for-you-group">
      <h2 className="day-heading">
        {title} <span className="for-you-count">({total ?? results.length})</span>
      </h2>
      <div className="event-grid">
        {results.map((r) => (
          <EventCard key={r.item.id} event={r.item} reasons={r.reasons} />
        ))}
      </div>
    </section>
  );
}

export default function ForYou() {
  const [events, setEvents] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [meta, setMeta] = useState(null);
  const [chip, setChip] = useState('alle');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { status } = useAuth();
  const locked = status === 'anon'; // Stellen gibt es nur mit Konto

  // Bearbeitet wird auf /profil; hier wird nur gelesen
  const [saved] = useState(() => loadProfile(browserStorage()));

  useEffect(() => {
    // Dieselbe Anfrage wie "Alle Events": ohne Profilangaben (Spec AC-10)
    if (status === 'loading') return;
    Promise.all([api.getEvents({}), status === 'anon' ? Promise.resolve([]) : api.getJobs({}), api.getJobsMeta().catch(() => null)])
      .then(([e, j, m]) => {
        setEvents(e);
        setJobs(j);
        setMeta(m);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [status]);

  const active = isActive(saved);
  const result = useMemo(() => rankEvents(events, saved, { today: todayIso() }), [events, saved]);

  const signals = useSignals();
  const orderedJobs = useMemo(() => {
    if (!active) return jobs.map((item) => ({ item, reasons: [] }));
    const r = rankJobs(jobs, saved, { today: todayIso(), signals });
    const ranked = [...r.top, ...r.maybe];
    const ids = new Set(ranked.map((x) => x.item.id));
    return [...ranked, ...jobs.filter((j) => !ids.has(j.id)).map((item) => ({ item, reasons: [] }))];
  }, [jobs, saved, active, signals]);

  // Events: mit Profil in Passungsgruppen, ohne Profil zeitlich sortiert. In "Alle" je Art nur die ersten SHORT.
  const showEvents = chip !== 'jobs';
  const showJobs = chip !== 'events';
  const cut = chip === 'alle';
  const groups = active
    ? [['Passt sehr gut', result.top], ['Könnte dich interessieren', result.maybe]]
    : [['Events', events.map((item) => ({ item, reasons: [] }))]];
  let room = cut ? SHORT : Infinity;
  const shownGroups = groups.map(([title, all]) => {
    const results = all.slice(0, room);
    room -= results.length;
    return { title, results, total: all.length };
  });
  const eventCount = groups.reduce((n, [, all]) => n + all.length, 0);
  const hasResults = eventCount > 0;
  const goal = saved.goals?.[0] ?? null; // das erste Ziel ist das Hauptziel
  const progress = goal ? goalProgress(goal) : null;

  return (
    <div className="event-list-page for-you-page">
      <SectionTabs tabs={DISCOVER_TABS} label="Entdecken" />
      <div className="page-intro">
        <h1>Für dich</h1>
        <p className="hint">
          Events und Jobs, die zu deinen Interessen passen. Dein Profil bleibt auf diesem Gerät und wird nicht an unseren
          Server geschickt. <Link to="/datenschutz">Mehr dazu</Link>
        </p>
      </div>

      {!active && (
        <div className="check-cta">
          <div>
            <h2>Arbeitsstil-Check</h2>
            <p className="hint">9 kurze Fragen, etwa 2 Minuten: Du bekommst einen Typ und ein Profil als Vorschlag, das du anpassen kannst.</p>
          </div>
          <Link className="btn" to="/fuer-dich/check">
            Check starten
          </Link>
        </div>
      )}

      {(active || goal) && (
        <p className="goal-hint">
          {!goal ? (
            <Link to="/profil">Ziel setzen: Dann zeigen wir dir deinen nächsten Schritt ›</Link>
          ) : !progress.total ? (
            <>
              <strong>Dein Ziel: {goal.kind}.</strong> <Link to="/profil">Schritte festlegen ›</Link>
            </>
          ) : (
            <>
              <strong>Dein Ziel: {goal.kind}</strong> · {progress.stageName}.{' '}
              {progress.next ? <Link to="/profil">Nächster Schritt: {progress.next.text} ›</Link> : <>Alle Schritte erledigt.</>}
            </>
          )}
        </p>
      )}

      {active ? (
        <ProfileSummary profile={saved} />
      ) : (
        <div className="check-cta">
          <div>
            <h2>Profil anlegen</h2>
            <p className="hint">Interessen, Ort und Zeitraum genügen für erste Empfehlungen. Studium, Erfahrung und Ziele kannst du ergänzen.</p>
          </div>
          <Link className="btn is-primary" to="/profil">
            Profil anlegen
          </Link>
        </div>
      )}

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
        <>
          {!hasResults && (
            <p className="hint">
              {active
                ? 'Gerade passt kein kommendes Event gut zu deinem Profil. Versuch mehr Kategorien, andere Schlagwörter oder einen längeren Zeitraum.'
                : 'Gerade keine kommenden Events.'}
            </p>
          )}
          {shownGroups.map((g) => (
            <ResultGroup key={g.title} title={g.title} results={g.results} total={g.total} />
          ))}
          {cut && eventCount > SHORT && (
            <p className="hint">
              <button type="button" className="link-button" onClick={() => setChip('events')}>
                Alle {eventCount} Events zeigen
              </button>
            </p>
          )}
          {active && result.otherCount > 0 && (
            <p className="hint for-you-more">
              {result.otherCount} weitere {result.otherCount === 1 ? 'Event passt' : 'Events passen'} weniger gut.{' '}
              <Link to="/">Alle Events ansehen</Link>
            </p>
          )}
        </>
      )}
      {!loading && !error && showJobs && (
        <section className="for-you-group">
          <h2 className="day-heading">Jobs & Praktika</h2>
          {locked && <JobTeasers meta={meta} limit={cut ? 3 : undefined} />}
          {!locked && jobs.length === 0 && (
            <p className="hint">
              Noch keine Stellen. <Link to="/jobs/einreichen">Eine einreichen</Link>
            </p>
          )}
          {!locked && (
            <div className="event-grid">
              {(cut ? orderedJobs.slice(0, SHORT) : orderedJobs).map((r) => (
                <JobCard key={r.item.id} job={r.item} meta={meta} reasons={r.reasons} />
              ))}
            </div>
          )}
          {!locked && cut && orderedJobs.length > SHORT && (
            <p className="hint">
              <button type="button" className="link-button" onClick={() => setChip('jobs')}>
                Alle {orderedJobs.length} Stellen zeigen
              </button>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
