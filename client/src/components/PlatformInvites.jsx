import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import IconButton from './IconButton';
import { CheckIcon, CopyIcon, PlusIcon, UndoIcon } from './Icons';

// „Auf den Student Hub einladen“: 5 Einladungen insgesamt, ab Level 2 (Spec 2026-12-15-netzwerk-zielbild, Stufe J8).
// Jede Einladung ist ein Link mit vorbereitetem Zugangscode; er gilt einmal und läuft nicht ab.
const linkOf = (code) => `${window.location.origin}/anmelden?code=${encodeURIComponent(code)}`;
const STATE = { offen: 'offen', eingeloest: 'eingelöst', zurueckgezogen: 'zurückgezogen' };

function Row({ item, onRevoke }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(linkOf(item.code));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <li className="platform-invite">
      <span className={`platform-invite-state is-${item.state}`}>{STATE[item.state]}</span>
      {item.state === 'offen' && (
        <>
          <code>{item.code}</code>
          <span className="row-actions">
            <IconButton icon={copied ? CheckIcon : CopyIcon} tone="primary" label={copied ? 'Link kopiert' : 'Link kopieren'} onClick={copy} />
            <IconButton icon={UndoIcon} label="Zurückziehen" onClick={() => onRevoke(item.id)} />
          </span>
        </>
      )}
      {item.state === 'eingeloest' && <span className="hint">{item.member ? `${item.member.displayName}, ihr seid verbunden` : 'Den Namen siehst du, sobald ihr verbunden seid.'}</span>}
    </li>
  );
}

export default function PlatformInvites() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.auth.memberInvites().then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);
  if (!data) return error ? <p role="alert">{error}</p> : null;
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.auth.createMemberInvite();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (id) => {
    try {
      setData(await api.auth.revokeMemberInvite(id));
    } catch (e) {
      setError(e.message);
    }
  };
  const visible = data.items.filter((i) => i.state !== 'zurueckgezogen');
  return (
    <section className="platform-invites" aria-label="Auf den Student Hub einladen">
      <h2 className="day-heading">
        Auf den Student Hub einladen ({data.left} von {data.quota} übrig)
      </h2>
      <p className="hint">Du kannst insgesamt {data.quota} Personen einladen. Jede Einladung ist ein Link mit Zugangscode, der einmal gilt. Eine noch nicht eingelöste kannst du zurückziehen und bekommst den Platz zurück. Die E-Mail der eingeladenen Person siehst du nie.</p>
      {!data.eligible && <p className="hint">Einladen kannst du ab Level {data.minLevel}. Du bist Level {data.level}.</p>}
      {data.eligible && (
        <button type="button" className="icon-btn-text" onClick={create} disabled={busy || data.left < 1}>
          <PlusIcon /> Einladung erzeugen
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {visible.length > 0 && (
        <ul className="invite-list">
          {visible.map((i) => (
            <Row key={i.id} item={i} onRevoke={revoke} />
          ))}
        </ul>
      )}
    </section>
  );
}
