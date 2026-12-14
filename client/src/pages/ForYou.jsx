import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import EventCard from '../components/EventCard';
import SectionTabs from '../components/SectionTabs';
import { EVENT_TABS } from '../lib/sections';
import { TYPES } from '../lib/check/types';
import { rankEvents } from '../lib/matching';
import { todayIso } from '../lib/matching/dates';
import { isActive, loadProfile } from '../lib/matching/profile';
import { goalProgress } from '../lib/profile/goalProgress';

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

function ResultGroup({ title, results }) {
  if (!results.length) return null;
  return (
    <section className="for-you-group">
      <h2 className="day-heading">
        {title} <span className="for-you-count">({results.length})</span>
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Bearbeitet wird auf /profil; hier wird nur gelesen
  const [saved] = useState(() => loadProfile(browserStorage()));

  useEffect(() => {
    // Dieselbe Anfrage wie "Alle Events": ohne Profilangaben (Spec AC-10)
    api
      .getEvents({})
      .then(setEvents)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const active = isActive(saved);
  const result = useMemo(() => rankEvents(events, saved, { today: todayIso() }), [events, saved]);

  const hasResults = result.top.length + result.maybe.length > 0;
  const goal = saved.goals?.[0] ?? null; // das erste Ziel ist das Hauptziel
  const progress = goal ? goalProgress(goal) : null;

  return (
    <div className="event-list-page for-you-page">
      <SectionTabs tabs={EVENT_TABS} label="Events" />
      <div className="page-intro">
        <h1>Für dich</h1>
        <p className="hint">
          Events, die zu deinen Interessen passen. Dein Profil bleibt auf diesem Gerät und wird nicht an unseren Server
          geschickt. <Link to="/datenschutz">Mehr dazu</Link>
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
          <Link className="btn" to="/profil">
            Profil anlegen
          </Link>
        </div>
      )}

      {active && (
        <>
          {loading && <p className="hint">Lade Events…</p>}
          {error && <p className="error">Fehler: {error}</p>}
          {!loading && !error && !hasResults && (
            <p className="hint">
              Gerade passt kein kommendes Event gut zu deinem Profil. Versuch mehr Kategorien, andere Schlagwörter oder
              einen längeren Zeitraum.
            </p>
          )}
          <ResultGroup title="Passt sehr gut" results={result.top} />
          <ResultGroup title="Könnte dich interessieren" results={result.maybe} />
          {!loading && result.otherCount > 0 && (
            <p className="hint for-you-more">
              {result.otherCount} weitere {result.otherCount === 1 ? 'Event passt' : 'Events passen'} weniger gut.{' '}
              <Link to="/">Alle Events ansehen</Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}
