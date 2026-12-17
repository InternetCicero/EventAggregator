import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { eventNote } from '../lib/network/eventNote';
import PlatformInvites from './PlatformInvites';
import QrCode from './QrCode';
import IconButton from './IconButton';
import { CheckIcon, CopyIcon, PlusIcon, ShareIcon, TrashIcon } from './Icons';

const MODES = [
  ['personal', 'Persönlich'],
  ['event', 'Event (24 Stunden)'],
  ['profile', 'Fester Code'],
];
const TITLES = { personal: 'Persönlicher Code', event: 'Event-Code', profile: 'Fester Code' };
const inviteUrl = (token) => `${window.location.origin}/netzwerk/einladung/${token}`;
const until = (ts) => new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function Code({ item, onEnd }) {
  const url = inviteUrl(item.token);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <li className="invite-code">
      <QrCode text={url} label={item.mode === 'event' ? 'QR-Code für dein Event' : item.mode === 'profile' ? 'QR-Code für dein Profil' : 'QR-Code für deine Einladung'} />
      <div className="invite-meta">
        <strong>{TITLES[item.mode]}</strong>
        <span className="hint">
          {item.note ? `„${item.note}“ · ` : ''}
          {item.expiresAt ? `gilt bis ${until(item.expiresAt)} · ${item.uses} von ${item.maxUses} genutzt` : `ohne Ablauf · ${item.uses}× genutzt`}
        </span>
        <div className="row-actions is-left">
          <IconButton icon={copied ? CheckIcon : CopyIcon} tone="primary" label={copied ? 'Link kopiert' : 'Link kopieren'} onClick={copy} />
          {navigator.share && <IconButton icon={ShareIcon} label="Teilen" onClick={() => navigator.share({ title: 'Vernetze dich mit mir', url }).catch(() => {})} />}
          <IconButton icon={TrashIcon} label={`Code beenden: ${TITLES[item.mode]}`} onClick={() => onEnd(item.id)} />
        </div>
      </div>
    </li>
  );
}

// „+ Kontakt“: Code oder Link erzeugen und zeigen (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 7a)
export default function InvitePanel() {
  const [mode, setMode] = useState('personal');
  const [note, setNote] = useState('');
  const [items, setItems] = useState(null);
  const [max, setMax] = useState(3);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.auth.invites().then((r) => (setItems(r.items.filter((i) => i.active)), setMax(r.maxActive))).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);
  // Event-Modus: Notiz mit dem Event von heute vorbelegen, wenn man dort zugesagt hat (nur ein Vorschlag, änderbar)
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (mode !== 'event' || prefilled) return undefined;
    let live = true;
    api.auth
      .attendance()
      .then((r) => live && (setNote((n) => n || eventNote(r.items)), setPrefilled(true)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [mode, prefilled]);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.auth.createInvite(mode, note);
      setNote('');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const end = async (id) => {
    setError(null);
    try {
      await api.auth.endInvite(id);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <section className="invite-panel" aria-label="Kontakt hinzufügen">
      <p className="hint">Zeig den Code oder schick den Link. Wer ihn öffnet und schon Mitglied ist, vernetzt sich mit einem Tipp mit dir. Für die Plattform selbst braucht man weiter einen Zugangscode.</p>
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Art des Codes">
          {MODES.map(([value, label]) => (
            <button key={value} type="button" className={mode === value ? 'seg is-active' : 'seg'} aria-pressed={mode === value} onClick={() => setMode(value)}>
              {label}
            </button>
          ))}
        </div>
        <label className="invite-note">
          <span>{mode === 'event' ? 'Notiz für alle, die du hier triffst' : mode === 'profile' ? 'Notiz für alle, die dich so finden (optional)' : 'Notiz (nur für euch beide, optional)'}</span>
          <input type="text" value={note} maxLength={60} placeholder="z. B. Karrieremesse TU, 15.12." onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="button" className="icon-btn-text" onClick={create} disabled={busy || (items?.length ?? 0) >= max}>
          <PlusIcon /> Code erzeugen
        </button>
      </div>
      {mode === 'event' && <p className="hint">Der Code gilt 24 Stunden, bis zu 200 Personen können ihn nutzen. Jede Person bekommt die Notiz automatisch als Herkunft und sieht sie vor dem Bestätigen.</p>}
      {mode === 'profile' && <p className="hint">Dein fester Code für Visitenkarte, Folie oder Profilbild: kein Ablauf, beliebig oft nutzbar, nur du bist darauf. Du kannst ihn jederzeit beenden und einen neuen erzeugen.</p>}
      {error && <p role="alert">{error}</p>}
      <p className="hint">
        Schon viele Kontakte bei LinkedIn? <Link to="/netzwerk/import">Kontakte importieren</Link>
      </p>
      {items?.length === 0 && <p className="hint">Noch kein aktiver Code.</p>}
      <ul className="invite-list">
        {items?.map((i) => (
          <Code key={i.id} item={i} onEnd={end} />
        ))}
      </ul>
      <PlatformInvites />
    </section>
  );
}
