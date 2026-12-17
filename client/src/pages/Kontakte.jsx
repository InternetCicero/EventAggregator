import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import ContactsSwitch from '../components/ContactsSwitch';
import InvitePanel from '../components/InvitePanel';
import NetworkTabs from '../components/NetworkTabs';
import { useAuth } from '../lib/auth';
import IconButton from '../components/IconButton';
import { CheckIcon, CloseIcon, PencilIcon, UndoIcon, UserMinusIcon, UserPlusIcon, UsersIcon } from '../components/Icons';

// Eine Zeile: links Name und Zusatz, rechts in fester Spalte die Aktionen (nur Symbole), darunter über die ganze Breite aufklappbare Felder
function Row({ m, detail, actions, children }) {
  return (
    <li className="contact-row">
      <div className="contact-main">
        <Link to={`/netzwerk/profil/${m.publicId}`}>{m.displayName}</Link> <span className="hint">Level {m.level}</span>
        {detail}
      </div>
      <div className="row-actions">{actions}</div>
      {children}
    </li>
  );
}

export const INTRO_REASONS = { ziel: 'gleiches Ziel', branche: 'gleiche Branche', event: 'gleiches Event', projekt: 'passt zu einem Projekt' };

// „Vorstellen“: zwei eigene Kontakte einander vorstellen. Fester Grund, optional ein Satz, beide müssen annehmen.
function IntroduceForm({ m, others, onDone, onClose }) {
  const [other, setOther] = useState('');
  const [reason, setReason] = useState('ziel');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const send = async (e) => {
    e.preventDefault();
    try {
      await api.auth.introduce(m.publicId, other, reason, note);
      onClose();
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
      <button type="button" className="btn-ghost" onClick={onClose}>
        Abbrechen
      </button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const reasonText = (m) => [m.invited && 'über eine Einladung verbunden', m.events > 0 && plural(m.events, 'gemeinsames Event', 'gemeinsame Events'), m.projects > 0 && plural(m.projects, 'gemeinsames Projekt', 'gemeinsame Projekte')].filter(Boolean).join(' · ');

// Notiz zu einem Kontakt: nur für mich sichtbar, ein Satz
function NoteForm({ m, onSaved, onClose }) {
  const [text, setText] = useState(m.note || '');
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    try {
      await api.auth.setConnectionNote(m.publicId, text);
      onClose();
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <form className="contact-note-form" onSubmit={save}>
      <input type="text" value={text} maxLength={200} aria-label={`Notiz zu ${m.displayName}`} placeholder="Woher kennst du die Person?" onChange={(e) => setText(e.target.value)} />
      <button type="submit">Speichern</button>
      <button type="button" className="btn-ghost" onClick={onClose}>
        Abbrechen
      </button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}

// Zeile eines Kontakts: Notiz, Vorstellen und Trennen als Symbole in der Aktionsspalte
function ConnectedRow({ m, others, onDone, onLeave, onSaved }) {
  const [panel, setPanel] = useState(null); // null | 'note' | 'intro'
  const toggle = (name) => setPanel((p) => (p === name ? null : name));
  return (
    <Row
      m={m}
      detail={m.note && <span className="contact-note">„{m.note}“</span>}
      actions={
        <>
          <IconButton icon={PencilIcon} label={`Notiz zu ${m.displayName} ${m.note ? 'ändern' : 'hinzufügen'}`} aria-expanded={panel === 'note'} onClick={() => toggle('note')} />
          {others.length > 0 && <IconButton icon={UsersIcon} label={`${m.displayName} vorstellen`} aria-expanded={panel === 'intro'} onClick={() => toggle('intro')} />}
          <IconButton icon={UserMinusIcon} label={`Verbindung trennen: ${m.displayName}`} onClick={onLeave} />
        </>
      }
    >
      {panel === 'note' && <NoteForm m={m} onSaved={onSaved} onClose={() => setPanel(null)} />}
      {panel === 'intro' && <IntroduceForm m={m} others={others} onDone={onDone} onClose={() => setPanel(null)} />}
    </Row>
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
                    <div className="contact-main">
                      <Link to={`/netzwerk/profil/${q.requester.publicId}`}>{q.requester.displayName}</Link> möchte <Link to={`/netzwerk/profil/${q.target.publicId}`}>{q.target.displayName}</Link> kennenlernen ({INTRO_REASONS[q.reason] ?? q.reason}). Stellst du sie vor?
                      {q.note && <span className="contact-note">„{q.note}“</span>}
                    </div>
                    <div className="row-actions">
                      <IconButton icon={CheckIcon} tone="primary" label={`${q.requester.displayName} ${q.target.displayName} vorstellen`} onClick={act(() => api.auth.answerIntroRequest(q.id, true), 'Vorgestellt. Jetzt muss die andere Person zustimmen.')} />
                      <IconButton icon={CloseIcon} label={`Bitte von ${q.requester.displayName} ablehnen`} onClick={act(() => api.auth.answerIntroRequest(q.id, false), 'Abgelehnt')} />
                    </div>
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
                    <div className="contact-main">
                      <Link to={`/netzwerk/profil/${i.introducer.publicId}`}>{i.introducer.displayName}</Link> stellt dir{' '}
                      <Link to={`/netzwerk/profil/${i.other.publicId}`}>{i.other.displayName}</Link> vor ({INTRO_REASONS[i.reason] ?? i.reason}).
                      {i.note && <span className="contact-note">„{i.note}“</span>}
                    </div>
                    <div className="row-actions">
                      <IconButton icon={CheckIcon} tone="primary" label={`Vorstellung von ${i.other.displayName} annehmen`} onClick={act(() => api.auth.answerIntroduction(i.id, true), 'Zugesagt')} />
                      <IconButton icon={CloseIcon} label={`Vorstellung von ${i.other.displayName} ablehnen`} onClick={act(() => api.auth.answerIntroduction(i.id, false), 'Abgelehnt')} />
                    </div>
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
                  <Row
                    key={m.publicId}
                    m={m}
                    actions={
                      <>
                        <IconButton icon={CheckIcon} tone="primary" label="Annehmen" onClick={act(() => api.auth.acceptConnection(m.publicId), 'Vernetzt')} />
                        <IconButton icon={CloseIcon} label="Ablehnen" onClick={act(() => api.auth.declineConnection(m.publicId), 'Abgelehnt')} />
                      </>
                    }
                  />
                ))}
              </ul>
            </section>
          )}
          {data.outgoing.length > 0 && (filter === 'anfragen' || data.connected.length === 0) && (
            <section>
              <h2 className="day-heading">Deine offenen Anfragen ({data.outgoing.length})</h2>
              <ul className="attendance-list">
                {data.outgoing.map((m) => (
                  <Row key={m.publicId} m={m} actions={<IconButton icon={UndoIcon} label={`Anfrage zurückziehen: ${m.displayName}`} onClick={act(() => api.auth.removeConnection(m.publicId), 'Zurückgezogen')} />} />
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
                  <Row
                    key={m.publicId}
                    m={m}
                    detail={<span className="hint suggestion-reason">{reasonText(m)}</span>}
                    actions={<IconButton icon={UserPlusIcon} tone="primary" label={`Vernetzen mit ${m.displayName}`} onClick={act(() => api.auth.connect(m.publicId), 'Anfrage gesendet')} />}
                  />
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
                  <ConnectedRow key={m.publicId} m={m} others={data.connected.filter((o) => o.publicId !== m.publicId)} onDone={(t) => (setMsg(t), load())} onLeave={act(() => api.auth.removeConnection(m.publicId), 'Getrennt')} onSaved={load} />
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
