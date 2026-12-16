import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import ContactsSwitch from '../components/ContactsSwitch';
import NetworkTabs from '../components/NetworkTabs';
import { useAuth } from '../lib/auth';

// Netzwerk -> Kontakte -> Rangliste (Umschalter): nur Mitglieder, die sich ausdrücklich eingetragen haben
export default function Rangliste() {
  const { status } = useAuth();
  const [scope, setScope] = useState('kontakte');
  const [period, setPeriod] = useState('woche');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (status !== 'user') return undefined;
    let live = true;
    api.auth.leaderboard(scope, period).then((r) => live && (setData(r), setError(null))).catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [status, scope, period]);
  if (status !== 'user')
    return (
      <div className="event-list-page">
        <p>
          <Link to="/anmelden">Anmelden</Link>, um die Rangliste zu sehen.
        </p>
      </div>
    );
  const choice = (value, current, set, label) => (
    <button type="button" className={current === value ? 'seg is-active' : 'seg'} aria-pressed={current === value} onClick={() => set(value)}>
      {label}
    </button>
  );
  return (
    <div className="event-list-page">
      <NetworkTabs />
      <div className="page-intro">
        <h1>Kontakte</h1>
        <p className="hint">Es erscheinen nur Mitglieder, die das unter „Ich → Sichtbarkeit“ erlaubt haben. Die Top 50 sind zu sehen, deinen eigenen Rang siehst nur du.</p>
      </div>
      <div className="toolbar">
        <ContactsSwitch />
        <div className="segmented" role="group" aria-label="Zeitraum">
          {choice('woche', period, setPeriod, 'Diese Woche')}
          {choice('gesamt', period, setPeriod, 'Gesamt')}
        </div>
        <div className="segmented" role="group" aria-label="Gruppe">
          {choice('kontakte', scope, setScope, 'Meine Kontakte')}
          {choice('alle', scope, setScope, 'Alle')}
          {choice('gruppe', scope, setScope, 'Meine Gruppe')}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {data?.noGroup && <p className="hint">Dein Zugang gehört zu keiner Gruppe.</p>}
      {data && !data.noGroup && (
        <>
          {data.entries.length === 0 && <p className="hint">Noch niemand in dieser Wertung.</p>}
          <ol className="leaderboard">
            {data.entries.map((e) => (
              <li key={e.publicId} value={e.rank} className={e.self ? 'is-self' : undefined}>
                <Link to={`/netzwerk/profil/${e.publicId}`}>{e.displayName}</Link> <span className="hint">Level {e.level}</span> <strong>{e.xp} XP</strong>
              </li>
            ))}
          </ol>
          <p className="hint">
            {data.me ? (data.me.rank ? `Dein Rang: ${data.me.rank} (${data.me.xp} XP)` : 'Du hast in dieser Wertung noch keine XP.') : 'Du erscheinst nicht in der Rangliste. Unter „Ich → Sichtbarkeit“ kannst du das ändern.'}
          </p>
        </>
      )}
    </div>
  );
}
