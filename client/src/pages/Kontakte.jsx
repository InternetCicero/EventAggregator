import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import NetworkTabs from '../components/NetworkTabs';
import { useAuth } from '../lib/auth';

function Row({ m, children }) {
  return (
    <li>
      <Link to={`/netzwerk/profil/${m.publicId}`}>{m.displayName}</Link> <span className="hint">Level {m.level}</span>
      {children}
    </li>
  );
}

// Netzwerk -> Kontakte: Anfragen, vernetzte Mitglieder (Spec 2026-12-14-vernetzen-rangliste)
export default function Kontakte() {
  const { status } = useAuth();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api.auth.connections().then(setData).catch((e) => setMsg(e.message)), []);
  useEffect(() => {
    if (status === 'user') load();
  }, [status, load]);
  if (status !== 'user')
    return (
      <div className="event-list-page">
        <p>
          <Link to="/anmelden">Anmelden</Link>, um dich zu vernetzen.
        </p>
      </div>
    );
  const act = (fn, ok) => async () => {
    setMsg(null);
    try {
      const r = await fn();
      setMsg(r?.awarded ? `${ok} · +${r.awarded} XP` : ok);
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  };
  return (
    <div className="event-list-page">
      <NetworkTabs />
      <div className="page-intro">
        <h1>Kontakte</h1>
        <p className="hint">Vernetzt seid ihr, wenn beide zustimmen. Das bringt beiden XP. Mitglieder findest du bei Events unter „Wer ist dabei?“.</p>
      </div>
      {data && (
        <>
          <section>
            <h2 className="day-heading">Anfragen an dich ({data.incoming.length})</h2>
            {data.incoming.length === 0 && <p className="hint">Keine offenen Anfragen.</p>}
            <ul className="attendance-list">
              {data.incoming.map((m) => (
                <Row key={m.publicId} m={m}>
                  <button type="button" onClick={act(() => api.auth.acceptConnection(m.publicId), 'Vernetzt')}>
                    Annehmen
                  </button>
                  <button type="button" className="btn-ghost" onClick={act(() => api.auth.declineConnection(m.publicId), 'Abgelehnt')}>
                    Ablehnen
                  </button>
                </Row>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="day-heading">Vernetzt ({data.connected.length})</h2>
            {data.connected.length === 0 && <p className="hint">Noch niemand. Schau bei einem Event auf „Wer ist dabei?“.</p>}
            <ul className="attendance-list">
              {data.connected.map((m) => (
                <Row key={m.publicId} m={m}>
                  <button type="button" className="btn-ghost" onClick={act(() => api.auth.removeConnection(m.publicId), 'Getrennt')} aria-label={`Verbindung trennen: ${m.displayName}`}>
                    Trennen
                  </button>
                </Row>
              ))}
            </ul>
          </section>
          {data.outgoing.length > 0 && (
            <section>
              <h2 className="day-heading">Deine offenen Anfragen ({data.outgoing.length})</h2>
              <ul className="attendance-list">
                {data.outgoing.map((m) => (
                  <Row key={m.publicId} m={m}>
                    <button type="button" className="btn-ghost" onClick={act(() => api.auth.removeConnection(m.publicId), 'Zurückgezogen')} aria-label={`Anfrage zurückziehen: ${m.displayName}`}>
                      Zurückziehen
                    </button>
                  </Row>
                ))}
              </ul>
            </section>
          )}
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
