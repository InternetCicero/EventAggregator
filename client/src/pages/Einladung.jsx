import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import NetworkTabs from '../components/NetworkTabs';
import { useAuth } from '../lib/auth';

// Netzwerk -> Einladung: Code eines Mitglieds öffnen, Herkunft sehen, mit einem Tipp vernetzen (Spec 2026-12-15-netzwerk-zielbild)
export default function Einladung() {
  const { token } = useParams();
  const { status } = useAuth();
  const [prev, setPrev] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  useEffect(() => {
    if (status !== 'user') return undefined;
    let live = true;
    api.auth
      .invitePreview(token)
      .then((r) => live && (setPrev(r), setNote(r.note)))
      .catch((e) => live && setError(e.status === 404 ? 'Dieser Code ist nicht gültig oder abgelaufen.' : e.message));
    return () => {
      live = false;
    };
  }, [status, token]);
  if (status !== 'user')
    return (
      <div className="event-list-page">
        <p>
          <Link to="/anmelden">Anmelden</Link>, um dich zu vernetzen. Danach öffne den Link noch einmal. Für ein Konto brauchst du einen Zugangscode.
        </p>
      </div>
    );
  const connect = async () => {
    setError(null);
    try {
      const r = await api.auth.redeemInvite(token, note);
      setDone(r);
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <div className="event-list-page">
      <NetworkTabs />
      <div className="page-intro">
        <h1>Vernetzen</h1>
      </div>
      {error && <p role="alert">{error}</p>}
      {done && (
        <p role="status">
          Ihr seid vernetzt{done.awarded ? ` · +${done.awarded} XP` : ''}. <Link to="/netzwerk">Zu deinen Kontakten</Link>
        </p>
      )}
      {prev && !done && (
        <section className="invite-preview">
          <p>
            <strong>{prev.inviter.displayName}</strong> möchte sich mit dir vernetzen.
          </p>
          {prev.connection === 'connected' ? (
            <p className="hint">Ihr seid schon vernetzt.</p>
          ) : (
            <>
              <label className="invite-note">
                <span>Deine Notiz zu {prev.inviter.displayName} (nur für dich sichtbar)</span>
                <input type="text" value={note} maxLength={60} onChange={(e) => setNote(e.target.value)} placeholder="Woher kennt ihr euch?" />
              </label>
              <button type="button" onClick={connect}>
                Vernetzen
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
