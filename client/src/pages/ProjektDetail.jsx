import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import NetworkTabs from '../components/NetworkTabs';
import IconButton from '../components/IconButton';
import { CheckIcon, CloseIcon, UndoIcon } from '../components/Icons';
import { useAuth } from '../lib/auth';

function Recommend({ id, candidates, onDone }) {
  const [to, setTo] = useState(candidates[0]?.publicId || '');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState(null);
  async function submit(e) {
    e.preventDefault();
    try {
      await api.auth.recommend(id, to, text);
      setText('');
      setMsg('Gesendet. Sichtbar wird sie erst, wenn die Person sie freigibt.');
      onDone();
    } catch (err) {
      setMsg(err.message);
    }
  }
  return (
    <form onSubmit={submit} className="visibility-form" aria-label="Empfehlung schreiben">
      <h3>Jemanden empfehlen</h3>
      <label className="filter-field">
        <span className="filter-label">Wen?</span>
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          {candidates.map((c) => (
            <option key={c.publicId} value={c.publicId}>
              {c.displayName}
            </option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span className="filter-label">Dein Text (20–600 Zeichen, keine Links oder Kontaktdaten)</span>
        <textarea rows={4} maxLength={600} required value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit">Empfehlung senden</button>
      {msg && <p className="hint" role="status">{msg}</p>}
    </form>
  );
}

// Projekt-Detail: bewerben, entscheiden, abschließen, bestätigen, empfehlen
export default function ProjektDetail() {
  const { id } = useParams();
  const { status } = useAuth();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  const [reporting, setReporting] = useState(false);
  const load = useCallback(() => api.auth.project(id).then((r) => (setP(r), setError(null))).catch(() => setError('Dieses Projekt ist nicht verfügbar.')), [id]);
  useEffect(() => {
    if (status === 'user') load();
  }, [status, load]);
  if (status !== 'user')
    return (
      <div className="event-list-page">
        <p>
          <Link to="/anmelden">Anmelden</Link>, um Projekte zu sehen.
        </p>
      </div>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!p) return <p className="hint">Lädt …</p>;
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
  const owner = p.mine === 'owner';
  const label = { open: 'offen', running: 'läuft', done: 'abgeschlossen', closed: 'beendet' }[p.status];
  return (
    <div className="event-list-page">
      <NetworkTabs />
      <h1>{p.title}</h1>
      <p className="hint">
        {p.category} · {p.format === 'online' ? 'Online' : p.format === 'onsite' ? 'Vor Ort' : 'Hybrid'}
        {p.city ? ` · ${p.city}` : ''} · {label} · {p.members}/{p.maxMembers} dabei
      </p>
      <p>{p.description}</p>
      {p.skills.length > 0 && <p>Gesucht: {p.skills.join(', ')}</p>}
      <section>
        <h2 className="day-heading">Team</h2>
        <ul className="attendance-list">
          {p.team.map((m, i) => (
            <li key={i}>
              {m.publicId ? <Link to={`/netzwerk/profil/${m.publicId}`}>{m.displayName}</Link> : m.displayName} <span className="hint">{m.role === 'owner' ? 'Inhaber' : 'Mitglied'}{p.status === 'done' ? (m.confirmed ? ' · Abschluss bestätigt' : ' · noch nicht bestätigt') : ''}</span>
            </li>
          ))}
        </ul>
      </section>
      {p.canApply && (
        <button type="button" onClick={act(() => api.auth.projectAction(id, 'apply'), 'Beworben. Der Inhaber entscheidet.')}>
          Mitmachen
        </button>
      )}
      {p.mine === 'applied' && (
        <p className="applied-row">
          <span>Beworben.</span>
          <IconButton icon={UndoIcon} label="Bewerbung zurückziehen" onClick={act(() => api.auth.projectAction(id, 'leave'), 'Bewerbung zurückgezogen')} />
        </p>
      )}
      {p.mine === 'accepted' && p.status !== 'done' && (
        <button type="button" className="btn-ghost" onClick={act(() => api.auth.projectAction(id, 'leave'), 'Du bist ausgetreten')}>
          Austreten
        </button>
      )}
      {p.canConfirm && (
        <button type="button" onClick={act(() => api.auth.projectAction(id, 'confirm'), 'Abschluss bestätigt')}>
          Abschluss bestätigen
        </button>
      )}
      {owner && p.applicants?.length > 0 && (
        <section>
          <h2 className="day-heading">Bewerbungen ({p.applicants.length})</h2>
          <ul className="attendance-list">
            {p.applicants.map((a) => (
              <li key={a.publicId} className="contact-row">
                <div className="contact-main">{a.publicId ? <Link to={`/netzwerk/profil/${a.publicId}`}>{a.displayName}</Link> : a.displayName}</div>
                {a.publicId && (
                  <div className="row-actions">
                    <IconButton icon={CheckIcon} tone="primary" label={`Aufnehmen: ${a.displayName}`} onClick={act(() => api.auth.projectMember(id, a.publicId, 'accept'), 'Aufgenommen')} />
                    <IconButton icon={CloseIcon} label={`Ablehnen: ${a.displayName}`} onClick={act(() => api.auth.projectMember(id, a.publicId, 'decline'), 'Abgelehnt')} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {owner && (p.status === 'open' || p.status === 'running') && (
        <div className="profile-actions">
          {p.status === 'open' && (
            <button type="button" className="btn-ghost" onClick={act(() => api.auth.projectAction(id, 'start'), 'Projekt läuft')}>
              Starten (keine neuen Bewerbungen)
            </button>
          )}
          <button type="button" onClick={act(() => api.auth.projectAction(id, 'complete'), 'Als abgeschlossen markiert. Die anderen bestätigen jetzt.')}>
            Als abgeschlossen markieren
          </button>
          <button type="button" className="btn-ghost" onClick={act(() => api.auth.projectAction(id, 'close'), 'Projekt beendet')}>
            Ohne Abschluss beenden
          </button>
        </div>
      )}
      {p.candidates?.length > 0 && <Recommend id={id} candidates={p.candidates} onDone={load} />}
      {!owner && (
        <div className="profile-actions">
          <button type="button" className="btn-ghost" onClick={() => setReporting((r) => !r)}>
            Melden
          </button>
        </div>
      )}
      {reporting && (
        <ul className="attendance-list" aria-label="Grund der Meldung">
          {[['spam', 'Spam oder Werbung'], ['beleidigung', 'Beleidigung'], ['falsche_angaben', 'Falsche Angaben'], ['sonstiges', 'Sonstiges']].map(([code, l]) => (
            <li key={code}>
              <button type="button" className="btn-ghost" onClick={act(async () => { await api.auth.report('project', String(p.id), code); setReporting(false); }, 'Danke, die Meldung ist angekommen.')}>
                {l}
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
