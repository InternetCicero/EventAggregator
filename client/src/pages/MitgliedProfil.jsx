import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../lib/auth';
import { typeById } from '../lib/check/types';
import { httpHref } from '../lib/safeUrl';
import WarmPath from '../components/WarmPath';

const REASONS = [
  ['spam', 'Spam oder Werbung'],
  ['beleidigung', 'Beleidigung'],
  ['falsche_angaben', 'Falsche Angaben'],
  ['sonstiges', 'Sonstiges'],
];

// Öffentliches Profil eines anderen Mitglieds (nur für angemeldete Mitglieder, nur bei Freigabe)
export default function MitgliedProfil() {
  const { publicId } = useParams();
  const { status } = useAuth();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  const [reporting, setReporting] = useState(false);
  const [conn, setConn] = useState(null);
  const [warm, setWarm] = useState(0); // Zahl der Wege über gemeinsame Kontakte
  const onPaths = useCallback((n) => setWarm(n), []);

  useEffect(() => {
    if (status !== 'user') return;
    let live = true;
    setP(null);
    setError(null);
    api.auth.publicProfile(publicId).then((r) => live && (setP(r), setConn(r.connection))).catch(() => live && setError('Dieses Profil ist nicht verfügbar.'));
    return () => {
      live = false;
    };
  }, [publicId, status]);

  if (status !== 'user')
    return (
      <div className="event-list-page">
        <p>
          <Link to="/anmelden">Anmelden</Link>, um Profile zu sehen.
        </p>
      </div>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!p) return <p className="hint">Lädt …</p>;
  const type = p.styleType ? typeById(p.styleType) : null;

  async function act(fn, ok) {
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <div className="event-list-page member-profile">
      <h1>{p.displayName}</h1>
      <p className="hint">
        Level {p.level}
        {p.projects?.length > 0 && ` · ${p.projects.length} abgeschlossene${p.projects.length === 1 ? 's' : ''} Projekt${p.projects.length === 1 ? '' : 'e'}`}
        {p.recommendations?.length > 0 && ` · ${p.recommendations.length} Empfehlung${p.recommendations.length === 1 ? '' : 'en'}`}
      </p>
      {p.bio && <p>{p.bio}</p>}
      <dl className="member-facts">
        {type && (
          <>
            <dt>Arbeitstyp</dt>
            <dd>{type.name}</dd>
          </>
        )}
        {p.studySubject && (
          <>
            <dt>Studium</dt>
            <dd>{p.studySubject}</dd>
          </>
        )}
        {p.city && (
          <>
            <dt>Stadt</dt>
            <dd>{p.city}</dd>
          </>
        )}
        {p.goalKinds.length > 0 && (
          <>
            <dt>Sucht</dt>
            <dd>{p.goalKinds.join(', ')}</dd>
          </>
        )}
        {p.linkedinUrl && httpHref(p.linkedinUrl) && (
          <>
            <dt>LinkedIn</dt>
            <dd>
              <a href={httpHref(p.linkedinUrl)} target="_blank" rel="noopener noreferrer nofollow">
                Profil bei LinkedIn
              </a>
            </dd>
          </>
        )}
        {p.attended !== null && (
          <>
            <dt>Events besucht</dt>
            <dd>{p.attended}</dd>
          </>
        )}
      </dl>
      {p.projects?.length > 0 && (
        <section>
          <h2 className="day-heading">Abgeschlossene Projekte ({p.projects.length})</h2>
          <ul className="attendance-list">
            {p.projects.map((pr) => (
              <li key={pr.id}>
                <Link to={`/netzwerk/projekte/${pr.id}`}>{pr.title}</Link> <span className="hint">{pr.category}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.recommendations?.length > 0 && (
        <section>
          <h2 className="day-heading">Empfehlungen</h2>
          {p.recommendations.map((r, i) => (
            <blockquote key={i} className="recommendation">
              {r.text}
              <footer className="hint">
                {r.authorName}, Projekt „{r.projectTitle}“
              </footer>
            </blockquote>
          ))}
        </section>
      )}
      {p.self ? (
        <p>
          <Link to="/sichtbarkeit">Mein Profil bearbeiten</Link>
        </p>
      ) : (
        <>
          {conn === 'none' && <WarmPath publicId={publicId} onPaths={onPaths} />}
        <div className="profile-actions">
          {conn === 'none' && (
            <button type="button" className={warm > 0 ? 'btn-ghost' : undefined} onClick={() => act(async () => { const r = await api.auth.connect(publicId); setConn(r.status); }, 'Anfrage gesendet')}>
              {warm > 0 ? 'Direkt vernetzen' : 'Vernetzen'}
            </button>
          )}
          {conn === 'pending_in' && (
            <button type="button" onClick={() => act(async () => { await api.auth.acceptConnection(publicId); setConn('connected'); }, 'Vernetzt')}>
              Anfrage annehmen
            </button>
          )}
          {conn === 'pending_out' && <span className="hint">Anfrage gesendet</span>}
          {conn === 'connected' && <span className="hint">✓ Vernetzt</span>}
          <button type="button" className="btn-ghost" onClick={() => setReporting((r) => !r)}>
            Melden
          </button>
          <button type="button" className="btn-ghost" onClick={() => act(async () => { await api.auth.block(publicId); setError('Dieses Profil ist nicht verfügbar.'); }, 'Blockiert.')}>
            Blockieren
          </button>
        </div>
        </>
      )}
      {reporting && (
        <ul className="attendance-list" aria-label="Grund der Meldung">
          {REASONS.map(([code, label]) => (
            <li key={code}>
              <button type="button" className="btn-ghost" onClick={() => act(async () => { await api.auth.report('profile', publicId, code); setReporting(false); }, 'Danke, die Meldung ist angekommen.')}>
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && (
        <p className="hint" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}
