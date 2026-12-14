import { useState } from 'react';
import { Link } from 'react-router-dom';
import { clearAttendance, setAttendance, useAttendance } from '../lib/attendance';
import { dayOf, todayIso } from '../lib/matching/dates';

// Zusage und "war dabei" an der Eventkarte (nur mit Konto). Zusage bringt keine XP, "war dabei" erst ab dem Eventtag.
export default function AttendanceButton({ event }) {
  const { items, enabled, accountsOn } = useAttendance();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [proof, setProof] = useState('');
  const [askProof, setAskProof] = useState(false);
  if (!accountsOn) return null;
  if (!enabled) {
    return (
      <p className="attendance-hint hint">
        <Link to="/anmelden">Mit Konto Teilnahmen eintragen und XP sammeln</Link>
      </p>
    );
  }
  const mine = items.find((i) => i.eventId === event.id);
  const started = dayOf(event.start_date) <= todayIso();

  async function run(fn) {
    setBusy(true);
    setMessage(null);
    try {
      const r = await fn();
      if (r?.awarded) setMessage(`+${r.awarded} XP${r.ticked ? ' · Schritt abgehakt' : ''}`);
      else if (r?.ticked) setMessage('Schritt abgehakt');
      setAskProof(false);
      setProof('');
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="attendance">
      <div className="attendance-actions">
        {mine?.status !== 'attended' && (
          <button type="button" className="btn-ghost" aria-pressed={mine?.status === 'going'} disabled={busy} onClick={() => run(() => (mine ? clearAttendance(event.id) : setAttendance(event, 'going')))}>
            {mine?.status === 'going' ? '✓ Ich gehe hin' : 'Ich gehe hin'}
          </button>
        )}
        {mine?.status === 'attended' ? (
          <span className="attendance-done">✓ War dabei</span>
        ) : (
          <button type="button" className="btn-ghost" disabled={busy || !started} title={started ? undefined : 'Erst ab dem Tag des Events'} onClick={() => setAskProof(true)}>
            War dabei
          </button>
        )}
      </div>
      {askProof && (
        <div className="attendance-proof">
          <label className="filter-field">
            <span className="filter-label">Nachweis (optional, +5 XP)</span>
            <input value={proof} maxLength={120} placeholder="z. B. Zusage per Mail vom 3.12." onChange={(e) => setProof(e.target.value)} />
          </label>
          <p className="hint">Nur ein kurzer Text, keine Links, E-Mail-Adressen oder Telefonnummern.</p>
          <div className="profile-actions">
            <button type="button" disabled={busy} onClick={() => run(() => setAttendance(event, 'attended', proof.trim()))}>
              Bestätigen
            </button>
            <button type="button" className="btn-ghost" onClick={() => setAskProof(false)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
