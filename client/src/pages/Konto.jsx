import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api';
import ProfileTabs from '../components/ProfileTabs';
import { useAuth } from '../lib/auth';
import { clearSyncMeta } from '../lib/profile/sync';
import { clearSavedSyncMeta } from '../lib/savedSync';
import { clearProfile, loadProfile, saveProfile } from '../lib/matching/profile';
import { parseSaved, serializeSaved } from '../lib/saved';
import { clearSaved, replaceSaved, useSavedItems } from '../lib/useSaved';

// Ist die Sitzung schon abgelaufen (401), soll das Abmelden trotzdem lokal aufräumen
async function endSession(call) {
  try {
    await call();
  } catch (err) {
    if (err.status !== 401) throw err;
  }
}

const dateOf = (ms) => (ms ? new Date(ms).toLocaleDateString('de-DE') : '–');

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

// Konto: Daten sichern/laden (immer auf Klick, mit Vorschau), Export, Abmelden, Löschen
export default function Konto() {
  const { status, user, refresh, setAnonymous } = useAuth();
  const navigate = useNavigate();
  const localSaved = useSavedItems();
  const [wipe, setWipe] = useState(true);
  const [preview, setPreview] = useState(null); // { saved: [...] | null, profile: obj | null }
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const linkedinMessage = { verknuepft: 'LinkedIn ist verknüpft.', belegt: 'Dieses LinkedIn-Konto gehört schon zu einem anderen Konto.', fehler: 'LinkedIn hat die Verknüpfung nicht bestätigt. Bitte versuche es noch einmal.', abgebrochen: 'Die Verknüpfung wurde abgebrochen.' }[new URLSearchParams(window.location.search).get('linkedin')];
  const leaving = useRef(false); // nach Abmelden/Löschen nicht auf /anmelden umleiten

  if (status === 'loading') return <p className="hint">Lädt …</p>;
  if (status === 'off') return <p className="hint">Konten sind derzeit nicht verfügbar.</p>;
  if (status !== 'user') return leaving.current ? null : <Navigate to="/anmelden" replace />;

  async function run(fn) {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      if (err.status === 401) setAnonymous();
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const localProfile = () => loadProfile(window.localStorage);

  const showPreview = () =>
    run(async () => {
      const [saved, profile] = await Promise.all([api.auth.getData('saved'), api.auth.getData('profile')]);
      setPreview({
        saved: saved.data ? parseSaved(JSON.stringify(saved.data)) : null,
        profile: profile.data || null,
      });
    });

  const upload = () =>
    run(async () => {
      await api.auth.putData('saved', JSON.parse(serializeSaved(localSaved)));
      const profile = localProfile();
      if (profile) await api.auth.putData('profile', profile);
      setPreview(null);
      setMessage('Merkliste und Profil sind im Konto gespeichert.');
    });

  const download_ = () =>
    run(async () => {
      if (preview.saved) replaceSaved(preview.saved);
      if (preview.profile) saveProfile(window.localStorage, preview.profile);
      setPreview(null);
      setMessage('Die Daten aus dem Konto sind jetzt auf diesem Gerät.');
    });

  const exportAll = () =>
    run(async () => {
      download('student-hub-konto.json', JSON.stringify(await api.auth.exportData(), null, 2));
    });

  function wipeLocal() {
    clearSaved();
    clearProfile(window.localStorage);
    clearSyncMeta(window.localStorage);
    clearSavedSyncMeta(window.localStorage);
  }

  const logout = () =>
    run(async () => {
      await endSession(api.auth.logout);
      if (wipe) wipeLocal();
      leaving.current = true;
      navigate('/', { replace: true });
      setAnonymous();
    });

  const logoutAll = () =>
    run(async () => {
      await endSession(api.auth.logoutAll);
      if (wipe) wipeLocal();
      leaving.current = true;
      navigate('/', { replace: true });
      setAnonymous();
    });

  const deleteAccount = () =>
    run(async () => {
      await api.auth.deleteAccount();
      wipeLocal();
      leaving.current = true;
      navigate('/', { replace: true });
      await refresh();
    });

  return (
    <div className="konto-page">
      <ProfileTabs />
      <h1>Mein Konto</h1>
      <p className="hint">
        Wer dich im Netzwerk sehen darf, stellst du unter <Link to="/sichtbarkeit">Sichtbarkeit</Link> ein.
      </p>
      <section className="konto-box">
        <p>
          <strong>{user.email}</strong>
          <br />
          <span className="hint">Mitglied seit {dateOf(user.createdAt)}</span>
        </p>
      </section>

      <section className="konto-box">
        <h2>Merkliste und Profil im Konto</h2>
        <p className="hint">
          Ihr Profil und Ihre Merkliste werden automatisch verschlüsselt im Konto gesichert und beim Anmelden auf jedem
          Gerät geladen. <Link to="/profil">Profil bearbeiten</Link>
        </p>
        <p>Auf diesem Gerät: {localSaved.length} gemerkte Events.</p>
        <div className="konto-actions">
          <button type="button" onClick={upload} disabled={busy}>
            Dieses Gerät ins Konto speichern
          </button>
          <button type="button" className="btn-ghost" onClick={showPreview} disabled={busy}>
            Aus dem Konto laden …
          </button>
        </div>
        {preview && (
          <div className="konto-preview" role="region" aria-label="Vorschau Konto-Daten">
            <p>
              Im Konto: {preview.saved ? `${preview.saved.length} gemerkte Events` : 'keine Merkliste'},{' '}
              {preview.profile ? 'ein Profil' : 'kein Profil'}.
            </p>
            <p className="hint">Beim Laden wird die Merkliste auf diesem Gerät ersetzt.</p>
            <button type="button" onClick={download_} disabled={busy || (!preview.saved && !preview.profile)}>
              Auf dieses Gerät übernehmen
            </button>{' '}
            <button type="button" className="btn-ghost" onClick={() => setPreview(null)}>
              Abbrechen
            </button>
          </div>
        )}
      </section>

      {(user?.linkedin?.available || user?.linkedin?.linked) && (
        <section className="konto-box">
          <h2>Mit LinkedIn anmelden</h2>
          {linkedinMessage && (
            <p className="hint" role="status">
              {linkedinMessage}
            </p>
          )}
          {user.linkedin.linked ? (
            <>
              <p className="hint">Dein Konto ist mit LinkedIn verknüpft. Es wird nur die Kennung gespeichert, kein Name und kein Foto.</p>
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => run(async () => { await api.auth.unlinkLinkedin(); await refresh(); setMessage('Verknüpfung gelöst.'); })}>
                Verknüpfung lösen
              </button>
            </>
          ) : (
            <>
              <p className="hint">Verknüpfe dein Konto einmal, danach meldest du dich mit einem Tipp an. Dabei erfahren wir nur eine Kennung von LinkedIn.</p>
              <a className="btn-ghost" href="/api/auth/linkedin/start?mode=link">
                Mit LinkedIn verknüpfen
              </a>
            </>
          )}
        </section>
      )}
      <section className="konto-box">
        <h2>Meine Daten</h2>
        <button type="button" className="btn-ghost" onClick={exportAll} disabled={busy}>
          Alle Daten als Datei herunterladen
        </button>
      </section>

      <section className="konto-box">
        <h2>Abmelden</h2>
        <label className="checkbox-label auth-check">
          <input type="checkbox" checked={wipe} onChange={(e) => setWipe(e.target.checked)} />
          Merkliste und Profil auf diesem Gerät entfernen (empfohlen auf fremden Geräten)
        </label>
        <div className="konto-actions">
          <button type="button" onClick={logout} disabled={busy}>
            Abmelden
          </button>
          <button type="button" className="btn-ghost" onClick={logoutAll} disabled={busy}>
            Auf allen Geräten abmelden
          </button>
        </div>
      </section>

      <section className="konto-box">
        <h2>Konto löschen</h2>
        <p className="hint">Löscht Ihr Konto samt gespeicherter Daten sofort. Das lässt sich nicht rückgängig machen.</p>
        {confirmDelete ? (
          <div className="konto-actions">
            <button type="button" className="btn-danger" onClick={deleteAccount} disabled={busy}>
              Ja, Konto endgültig löschen
            </button>
            <button type="button" className="btn-ghost" onClick={() => setConfirmDelete(false)}>
              Abbrechen
            </button>
          </div>
        ) : (
          <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)}>
            Konto löschen …
          </button>
        )}
      </section>

      {message && <p className="success" role="status">{message}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
