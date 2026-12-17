import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import ProfileTabs from '../components/ProfileTabs';
import { useAuth } from '../lib/auth';

// Anmelden und Registrieren ohne Passwort: E-Mail eingeben, 8-stelligen Code aus der Mail bestätigen.
const LINKEDIN_MESSAGES = {
  unbekannt: 'Dieses LinkedIn-Konto ist noch mit keinem Konto verknüpft. Melde dich mit E-Mail an und verknüpfe LinkedIn unter „Mein Konto“. Ein neues Konto brauchst du nicht, ein Zugangscode genügt wie bisher.',
  abgelaufen: 'Die Anmeldung mit LinkedIn ist abgelaufen. Bitte versuche es noch einmal.',
  abgebrochen: 'Die Anmeldung mit LinkedIn wurde abgebrochen.',
  fehler: 'LinkedIn hat die Anmeldung nicht bestätigt. Bitte versuche es später noch einmal oder nutze den Code per E-Mail.',
  anmelden: 'Melde dich an, um LinkedIn zu verknüpfen.',
};

export default function Anmelden() {
  const { status, refresh, linkedin } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const invitedCode = params.get('code') ?? ''; // Link einer Einladung: Code und Registrieren sind schon vorbereitet
  const [mode, setMode] = useState(invitedCode ? 'register' : 'login'); // login | register
  const [step, setStep] = useState('form'); // form | code
  const [email, setEmail] = useState('');
  const [accessCode, setAccessCode] = useState(invitedCode.slice(0, 40));
  const [consent, setConsent] = useState(false);
  const [age, setAge] = useState(false);
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fromLinkedin = LINKEDIN_MESSAGES[new URLSearchParams(window.location.search).get('linkedin')] ?? '';

  if (status === 'loading') return <p className="hint">Lädt …</p>;
  if (status === 'off') return <p className="hint">Konten sind derzeit nicht verfügbar.</p>;
  if (status === 'user') return <Navigate to="/konto" replace />;

  async function submitForm(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') {
        await api.auth.register({ email, accessCode, consent, ageConfirmed: age });
      } else {
        await api.auth.requestLogin(email);
      }
      setStep('code');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.auth.verify(code.replace(/\s+/g, ''), remember);
      await refresh();
      navigate('/konto', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (step === 'code') {
    return (
      <>
        <ProfileTabs />
        <form className="admin-login auth-form" onSubmit={submitCode}>
          <h1>Code eingeben</h1>
          <p className="hint">
            Wenn die Angaben stimmen, haben wir Ihnen einen 8-stelligen Code per E-Mail geschickt. Er gilt 10 Minuten und
            nur in diesem Browser.
          </p>
          <label>
            Code aus der E-Mail
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              required
              autoFocus
            />
          </label>
          <label className="checkbox-label auth-check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Auf diesem Gerät angemeldet bleiben
          </label>
          <button type="submit" disabled={busy}>
            Bestätigen
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="btn-ghost" onClick={() => { setStep('form'); setCode(''); setError(''); }}>
            Zurück
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <ProfileTabs />
      <form className="admin-login auth-form" onSubmit={submitForm}>
        <h1>{mode === 'login' ? 'Anmelden' : 'Konto anlegen'}</h1>
        <div className="mode-switch">
          <button type="button" className={mode === 'login' ? 'mode-btn active' : 'mode-btn'} onClick={() => { setMode('login'); setError(''); }}>
            Anmelden
          </button>
          <button type="button" className={mode === 'register' ? 'mode-btn active' : 'mode-btn'} onClick={() => { setMode('register'); setError(''); }}>
            Registrieren
          </button>
        </div>
        <p className="hint">Kein Passwort nötig: Sie bekommen einen Code per E-Mail.</p>
        <label>
          E-Mail-Adresse
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        {mode === 'register' && (
        <>
            <label>
              Zugangscode
              <input value={accessCode} onChange={(e) => setAccessCode(e.target.value)} autoComplete="off" spellCheck="false" required />
            </label>
            <p className="hint">Konten gibt es vorerst nur mit Zugangscode. Den erhalten Sie von der Person, die Sie eingeladen hat.</p>
            <label className="checkbox-label auth-check">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
              <span>
                Ich habe die <Link to="/datenschutz">Datenschutzerklärung</Link> und die{' '}
                <Link to="/nutzungsregeln">Nutzungsregeln</Link> gelesen und stimme zu.
              </span>
            </label>
            <label className="checkbox-label auth-check">
              <input type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} required />
              Ich bin mindestens 16 Jahre alt.
            </label>
        </>
      )}
      <button type="submit" disabled={busy}>
        Code per E-Mail senden
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
    {fromLinkedin && (
      <p className="hint" role="status">
        {fromLinkedin}
      </p>
    )}
    {linkedin && mode === 'login' && (
      <p>
        <a className="btn-ghost" href="/api/auth/linkedin/start">
          Mit LinkedIn anmelden
        </a>
      </p>
    )}
  </>
  );
}
