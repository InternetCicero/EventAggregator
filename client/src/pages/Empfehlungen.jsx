import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import NetworkTabs from '../components/NetworkTabs';
import { useAuth } from '../lib/auth';

// Netzwerk -> Empfehlungen: erhaltene freigeben, geschriebene verwalten
export default function Empfehlungen() {
  const { status } = useAuth();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api.auth.recommendations().then(setData).catch((e) => setMsg(e.message)), []);
  useEffect(() => {
    if (status === 'user') load();
  }, [status, load]);
  if (status !== 'user')
    return (
      <div className="event-list-page">
        <p>
          <Link to="/anmelden">Anmelden</Link>, um Empfehlungen zu sehen.
        </p>
      </div>
    );
  const act = (fn, ok) => async () => {
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  };
  return (
    <div className="event-list-page">
      <NetworkTabs />
      <div className="page-intro">
        <h1>Empfehlungen</h1>
        <p className="hint">Eine Empfehlung kann nur schreiben, wer mit dir ein Projekt abgeschlossen hat. Andere sehen sie erst, wenn du sie freigibst.</p>
      </div>
      {data && (
        <>
          <section>
            <h2 className="day-heading">Für dich ({data.received.length})</h2>
            {data.received.length === 0 && <p className="hint">Noch keine Empfehlungen.</p>}
            {data.received.map((r) => (
              <blockquote key={r.id} className="recommendation">
                {r.text}
                <footer className="hint">
                  {r.authorName}, Projekt „{r.projectTitle}“ · {r.status === 'approved' ? 'auf deinem Profil sichtbar' : 'wartet auf deine Freigabe'}
                </footer>
                <div className="profile-actions">
                  {r.status === 'pending' && (
                    <button type="button" onClick={act(() => api.auth.respondRecommendation(r.id, 'approve'), 'Freigegeben · +10 XP')}>
                      Freigeben
                    </button>
                  )}
                  <button type="button" className="btn-ghost" onClick={act(() => api.auth.respondRecommendation(r.id, 'decline'), r.status === 'approved' ? 'Verborgen' : 'Abgelehnt')}>
                    {r.status === 'approved' ? 'Verbergen' : 'Ablehnen'}
                  </button>
                </div>
              </blockquote>
            ))}
          </section>
          <section>
            <h2 className="day-heading">Von dir geschrieben ({data.written.length})</h2>
            {data.written.length === 0 && <p className="hint">Du hast noch niemanden empfohlen. Das geht in einem abgeschlossenen Projekt.</p>}
            {data.written.map((r) => (
              <blockquote key={r.id} className="recommendation">
                {r.text}
                <footer className="hint">
                  An {r.recipientName}, Projekt „{r.projectTitle}“ · {{ pending: 'noch nicht freigegeben', approved: 'freigegeben', declined: 'abgelehnt' }[r.status]}
                </footer>
                <button type="button" className="btn-ghost" onClick={act(() => api.auth.withdrawRecommendation(r.id), 'Zurückgezogen')}>
                  Zurückziehen
                </button>
              </blockquote>
            ))}
          </section>
        </>
      )}
      {msg && (
        <p className="hint" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}
