import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import ProfileTabs from '../components/ProfileTabs';
import { useAuth } from '../lib/auth';
import { httpHref } from '../lib/safeUrl';

// "Ich" -> Ressourcen: geschützte Inhalte mit Punkten freischalten (Spec 2026-12-14-geschuetzte-ressourcen)
export default function Ressourcen() {
  const { status } = useAuth();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api.auth.resources().then(setData).catch((e) => setMsg(e.message)), []);
  useEffect(() => {
    if (status === 'user') load();
  }, [status, load]);
  if (status !== 'user')
    return (
      <div className="event-list-page">
        <ProfileTabs />
        <h1>Ressourcen</h1>
        <p>
          <Link to="/anmelden">Anmelden</Link>, um Punkte zu sammeln und Ressourcen freizuschalten.
        </p>
      </div>
    );
  const unlock = (r) => async () => {
    setMsg(null);
    try {
      await api.auth.unlockResource(r.id);
      setMsg(`„${r.title}“ ist freigeschaltet.`);
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  };
  const openLink = (r) => async () => {
    try {
      const c = await api.auth.resourceLink(r.id);
      const href = httpHref(c.url);
      if (href) window.open(href, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setMsg(e.message);
    }
  };
  return (
    <div className="event-list-page">
      <ProfileTabs />
      <div className="page-intro">
        <h1>Ressourcen</h1>
        <p className="hint">Mit Punkten aus Teilnahmen, Kontakten und Projekten schaltest du Inhalte frei. Dein Level sinkt dadurch nie.</p>
      </div>
      {data && (
        <>
          <p>
            <strong>{data.balance} Punkte</strong> verfügbar
          </p>
          {data.items.length === 0 && <p className="hint">Noch keine Ressourcen.</p>}
          <ul className="project-list">
            {data.items.map((r) => (
              <li key={r.id} className="project-card">
                <h2>{r.title}</h2>
                <p>{r.description}</p>
                {r.unlocked ? (
                  r.type === 'link' ? (
                    <button type="button" onClick={openLink(r)}>
                      Öffnen
                    </button>
                  ) : (
                    <a className="btn-link" href={`/api/me/resources/${encodeURIComponent(r.id)}/content`} download>
                      Herunterladen
                    </a>
                  )
                ) : (
                  <button type="button" disabled={data.balance < r.cost} onClick={unlock(r)}>
                    Für {r.cost} Punkte freischalten
                  </button>
                )}
                {!r.unlocked && data.balance < r.cost && <p className="hint">Dir fehlen noch {r.cost - data.balance} Punkte.</p>}
              </li>
            ))}
          </ul>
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
