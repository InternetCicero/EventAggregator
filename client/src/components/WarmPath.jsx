import { useEffect, useState } from 'react';
import { api } from '../api';
import { INTRO_REASONS } from '../pages/Kontakte';

// „Warme Wege“ (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 7d): über einen gemeinsamen Kontakt vorstellen lassen
export default function WarmPath({ publicId, onPaths }) {
  const [paths, setPaths] = useState([]);
  const [via, setVia] = useState('');
  const [reason, setReason] = useState('ziel');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  useEffect(() => {
    let live = true;
    api.auth
      .profilePaths(publicId)
      .then((r) => {
        if (!live) return;
        setPaths(r.items);
        setVia(r.items[0]?.publicId ?? '');
        onPaths?.(r.items.length);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [publicId, onPaths]);
  if (paths.length === 0) return null;
  const names = paths.map((p) => p.displayName).join(', ');
  const send = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await api.auth.requestIntro(via, publicId, reason, note);
      setSent(paths.find((p) => p.publicId === via)?.displayName ?? '');
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <section className="warm-path" aria-label="Über gemeinsame Kontakte">
      <p>
        Gemeinsame Kontakte: <strong>{names}</strong>
      </p>
      {sent ? (
        <p role="status">Bitte an {sent} gesendet. Wenn {sent} zustimmt, bekommt die Person eine Vorstellung von dir.</p>
      ) : (
        <form className="intro-form" onSubmit={send}>
          {paths.length > 1 && (
            <select value={via} onChange={(e) => setVia(e.target.value)} aria-label="Über wen vorstellen lassen">
              {paths.map((p) => (
                <option key={p.publicId} value={p.publicId}>
                  {p.displayName}
                </option>
              ))}
            </select>
          )}
          <select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Grund der Bitte">
            {Object.entries(INTRO_REASONS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input type="text" value={note} maxLength={140} placeholder="Ein Satz dazu (optional)" aria-label="Ein Satz zur Bitte" onChange={(e) => setNote(e.target.value)} />
          <button type="submit">Vorstellen lassen</button>
          {error && <span role="alert">{error}</span>}
        </form>
      )}
    </section>
  );
}
