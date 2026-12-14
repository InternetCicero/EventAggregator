import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../lib/auth';

// Fragt nach der Anmeldung einmal nach der Sichtbarkeit. Standard bleibt privat (Spec 2026-12-14-sichtbarkeit).
export default function VisibilityPrompt() {
  const { status } = useAuth();
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (status !== 'user') return setShow(false);
    let live = true;
    api.auth.visibility().then((v) => live && setShow(!v.askedAt)).catch(() => {});
    return () => {
      live = false;
    };
  }, [status]);
  if (!show || pathname === '/sichtbarkeit' || pathname === '/anmelden') return null;
  const keepPrivate = async () => {
    setShow(false);
    try {
      await api.auth.visibilityAsked();
    } catch {
      /* wird beim nächsten Besuch erneut gefragt */
    }
  };
  return (
    <aside className="visibility-prompt" role="region" aria-label="Sichtbarkeit">
      <p>
        <strong>Soll dich jemand sehen?</strong> Bisher ist alles privat. Wenn du magst, legst du ein kleines öffentliches Profil an, mit einem Namen, den du selbst wählst.
      </p>
      <div className="profile-actions">
        <Link className="btn-link" to="/sichtbarkeit">
          Sichtbarkeit einstellen
        </Link>
        <button type="button" className="btn-ghost" onClick={keepPrivate}>
          Privat lassen
        </button>
      </div>
    </aside>
  );
}
