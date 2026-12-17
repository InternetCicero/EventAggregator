import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import ContactsSwitch from '../components/ContactsSwitch';
import InvitePanel from '../components/InvitePanel';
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

export const INTRO_REASONS = { ziel: 'gleiches Ziel', branche: 'gleiche Branche', event: 'gleiches Event', projekt: 'passt zu einem Projekt' };

// „Vorstellen“: zwei eigene Kontakte einander vorstellen. Fester Grund, optional ein Satz, beide müssen annehmen.
function Introduce({ m, others, onDone }) {
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState('');
  const [reason, setReason] = useState('ziel');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  if (others.length === 0) return null;
  if (!open)
    return (
      <button type="button" className="btn-ghost" onClick={() => setOpen(true)} aria-label={`${m.displayName} vorstellen`}>
        Vorstellen
      </button>
    );
  const send = async (e) => {
    e.preventDefault();
    try {
      await api.auth.introduce(m.publicId, other, reason, note);
      setOpen(false);
      onDone('Vorstellung gesendet. Beide müssen zustimmen.');
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <form className="intro-form" onSubmit={send}>
      <label>
        <span className="visually-hidden">Wem möchtest du {m.displayName} vorstellen?</span>
        <select value={other} required onChange={(e) => setOther(e.target.value)} aria-label={`${m.displayName} vorstellen an`}>
          <option value="">… vorstellen an</option>
          {others.map((o) => (
            <option key={o.publicId} value={o.publicId}>
              {o.displayName}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="visually-hidden">Grund</span>
        <select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Grund der Vorstellung">
          {Object.entries(INTRO_REASONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <input type="text" value={note} maxLength={140} placeholder="Ein Satz dazu (optional)" aria-label="Ein Satz zur Vorstellung" onChange={(e) => setNote(e.target.value)} />
      <button type="submit">Vorstellen</button>
      <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
        Abbrechen
      </button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const reasonText = (m) => [m.invited && 'über eine Einladung verbunden', m.events > 0 && plural(m.events, 'gemeinsames Event', 'gemeinsame Events'), m.projects > 0 && plural(m.projects, 'gemeinsames Projekt', 'gemeinsame Projekte')].filter(Boolean).join(' · ');

// Notiz zu einem Kontakt: nur für mich sichtbar, ein Satz
function Note({ m, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(m.note || '');
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    try {
      await api.auth.setConnectionNote(m.publicId, text);
      setEditing(false);
      setError(null);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  };
  if (!editing)
    return (
      <>
        {m.note && <span className="contact-note">„{m.note}“</span>}
        <button type="button" className="btn-ghost" onClick={() => setEditing(true)} aria-label={`Notiz zu ${m.displayName} ${m.note ? 'ändern' : 'hinzufügen'}`}>
          {m.note ? 'Notiz ändern' : 'Notiz'}
        </button>
      </>
    );
  return (
    <form className="contact-note-form" onSubmit={save}>
      <input type="text" value={text} maxLength={200} aria-label={`Notiz zu ${m.displayName}`} placeholder="Woher kennst du die Person?" onChange={(e) => setText(e.target.value)} />
      <button type="submit">Speichern</button>
      <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>
        Abbrechen
      </button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}

// Netzwerk -> Kontakte: eine Liste, Anfragen oben, „+ Kontakt“ als einzige Hauptaktion (Spec 2026-12-15-netzwerk-zielbild)
export default function Kontakte() {
  const { status, refresh } = useAuth();
  const [data, setData] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [intros, setIntros] = useState([]);
  const [requests, setRequests] = useState([]);
  const [msg, setMsg] = useState(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('alle');
  const [query, setQuery] = useState('');
  const load = useCallback(
    () =>
      Promise.all([api.auth.connections(), api.auth.suggestions(), api.auth.introductions(), api.auth.introRequests()])
        .then(([c, s, i, q]) => (setData(c), setSuggestions(s.items), setIntros(i.items), setRequests(q.items)))
        .catch((e) => setMsg(e.message)),
    [],
  );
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
      refresh(); // Punkt am Menüpunkt „Netzwerk“ aktualisieren
    } catch (e) {
      setMsg(e.message);
    }
  };
  const open = (data?.incoming.length ?? 0) + (data?.outgoing.length ?? 0) + intros.length + requests.length;
  const needle = query.trim().toLowerCase();
  const connected = data?.connected.filter((m) => !needle || m.displayName.toLowerCase().includes(needle) || (m.note || '').toLowerCase().includes(needle)) ?? [];
  return (
    <div className="event-list-page">
      <NetworkTabs />
      <div className="page-intro">
        <h1>Kontakte</h1>
        <p className="hint">Vernetzt seid ihr, wenn beide zustimmen. Das bringt beiden XP. Mitglieder findest du bei Events unter „Wer ist dabei?“ oder du vernetzt dich per Code. <Link to="/netzwerk/anleitung">So funktioniert das Netzwerk</Link></p>
      </div>
      <div className="toolbar">
        <ContactsSwitch />
        <button type="button" className="toolbar-main" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
          + Kontakt
        </button>
      </div>
      {adding && <InvitePanel />}
      {data && (
        <>
          <div className="toolbar">
            <div className="segmented" role="group" aria-label="Filter">
              <button type="button" className={filter === 'alle' ? 'seg is-active' : 'seg'} aria-pressed={filter === 'alle'} onClick={() => setFilter('alle')}>
                Alle
              </button>
              <button type="button" className={filter === 'anfragen' ? 'seg is-active' : 'seg'} aria-pressed={filter === 'anfragen'} onClick={() => setFilter('anfragen')}>
                Anfragen{open > 0 ? ` (${open})` : ''}
              </button>
              <button type="button" className={filter === 'vorschlaege' ? 'seg is-active' : 'seg'} aria-pressed={filter === 'vorschlaege'} onClick={() => setFilter('vorschlaege')}>
                Vorschläge{suggestions.length > 0 ? ` (${suggestions.length})` : ''}
              </button>
            </div>
            {filter === 'alle' && data.connected.length > 5 && (
              <label className="contact-search">
                <span className="visually-hidden">In Kontakten suchen</span>
                <input type="search" value={query} placeholder="In deinen Kontakten suchen" onChange={(e) => setQuery(e.target.value)} />
              </label>
            )}
          </div>
          {requests.length > 0 && (
            <section>
              <h2 className="day-heading">Bitten um Vorstellung ({requests.length})</h2>
              <ul className="attendance-list">
                {requests.map((q) => (
                  <li key={q.id} className="intro-card">
                    <span>
                      <Link to={`/netzwerk/profil/${q.requester.publicId}`}>{q.requester.displayName}</Link> möchte <Link to={`/netzwerk/profil/${q.target.publicId}`}>{q.target.displayName}</Link> kennenlernen ({INTRO_REASONS[q.reason] ?? q.reason}). Stellst du sie vor?
                    </span>
                    {q.note && <span className="contact-note">„{q.note}“</span>}
                    <button type="button" onClick={act(() => api.auth.answerIntroRequest(q.id, true), 'Vorgestellt. Jetzt muss die andere Person zustimmen.')} aria-label={`${q.requester.displayName} ${q.target.displayName} vorstellen`}>
                      Vorstellen
                    </button>
                    <button type="button" className="btn-ghost" onClick={act(() => api.auth.answerIntroRequest(q.id, false), 'Abgelehnt')} aria-label={`Bitte von ${q.requester.displayName} ablehnen`}>
                      Ablehnen
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {intros.length > 0 && (
            <section>
              <h2 className="day-heading">Vorstellungen ({intros.length})</h2>
              <ul className="attendance-list">
                {intros.map((i) => (
                  <li key={i.id} className="intro-card">
                    <span>
                      <Link to={`/netzwerk/profil/${i.introducer.publicId}`}>{i.introducer.displayName}</Link> stellt dir{' '}
                      <Link to={`/netzwerk/profil/${i.other.publicId}`}>{i.other.displayName}</Link> vor ({INTRO_REASONS[i.reason] ?? i.reason}).
                    </span>
                    {i.note && <span className="contact-note">„{i.note}“</span>}
                    <button type="button" onClick={act(() => api.auth.answerIntroduction(i.id, true), 'Zugesagt')} aria-label={`Vorstellung von ${i.other.displayName} annehmen`}>
                      Annehmen
                    </button>
                    <button type="button" className="btn-ghost" onClick={act(() => api.auth.answerIntroduction(i.id, false), 'Abgelehnt')} aria-label={`Vorstellung von ${i.other.displayName} ablehnen`}>
                      Ablehnen
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(data.incoming.length > 0 || filter === 'anfragen') && (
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
          )}
          {data.outgoing.length > 0 && (filter === 'anfragen' || data.connected.length === 0) && (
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
          {filter === 'vorschlaege' && (
            <section>
              <h2 className="day-heading">Du kennst vielleicht</h2>
              <p className="hint">Mitglieder, die bei denselben Events zugesagt oder am selben Projekt mitgearbeitet haben und ihre Teilnahme freigegeben haben.</p>
              {suggestions.length === 0 && <p className="hint">Gerade keine Vorschläge. Sie erscheinen, sobald du Events zusagst oder bei Projekten mitmachst.</p>}
              <ul className="attendance-list">
                {suggestions.map((m) => (
                  <Row key={m.publicId} m={m}>
                    <span className="hint suggestion-reason">{reasonText(m)}</span>
                    <button type="button" onClick={act(() => api.auth.connect(m.publicId), 'Anfrage gesendet')} aria-label={`Vernetzen mit ${m.displayName}`}>
                      Vernetzen
                    </button>
                  </Row>
                ))}
              </ul>
            </section>
          )}
          {filter === 'alle' && (
            <section>
              <h2 className="day-heading">Vernetzt ({data.connected.length})</h2>
              {data.connected.length === 0 && <p className="hint">Noch niemand. Zeig einen Code mit „+ Kontakt“ oder schau bei einem Event auf „Wer ist dabei?“.</p>}
              {data.connected.length > 0 && connected.length === 0 && <p className="hint">Keine Treffer.</p>}
              <ul className="attendance-list">
                {connected.map((m) => (
                  <Row key={m.publicId} m={m}>
                    <Note m={m} onSaved={load} />
                    <Introduce m={m} others={data.connected.filter((o) => o.publicId !== m.publicId)} onDone={(t) => (setMsg(t), load())} />
                    <button type="button" className="btn-ghost" onClick={act(() => api.auth.removeConnection(m.publicId), 'Getrennt')} aria-label={`Verbindung trennen: ${m.displayName}`}>
                      Trennen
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
