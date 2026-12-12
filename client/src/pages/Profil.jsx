import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import CvImport from '../components/CvImport';
import PersonalSections from '../components/PersonalSections';
import ProfileEditor from '../components/ProfileEditor';
import ProfileTabs from '../components/ProfileTabs';
import { useAuth } from '../lib/auth';
import { TYPES } from '../lib/check/types';
import { clearProfile, emptyProfile, hasContent, isActive, loadProfile, saveProfile } from '../lib/matching/profile';

// Profil v2 (Spec 2026-12-11-profil-v2, Abschnitt 8): eine Seite für Interessen und persönliche Angaben.

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function Profil() {
  const { status } = useAuth();
  const [categories, setCategories] = useState([]);
  const [formats, setFormats] = useState([]);
  const [tags, setTags] = useState([]);
  const [saved, setSaved] = useState(() => loadProfile(browserStorage()));
  const [draft, setDraft] = useState(saved);
  const [message, setMessage] = useState(null); // { kind: 'ok' | 'warn', text }

  useEffect(() => {
    api.getCategories().then(setCategories).catch(() => {});
    api.getFormats().then(setFormats).catch(() => {});
    api.getTags().then(setTags).catch(() => {});
  }, []);

  const style = saved.style ? TYPES.find((t) => t.id === saved.style.type) : null;

  function change(next) {
    setDraft(next);
    setMessage(null);
  }

  function handleSave() {
    const stored = saveProfile(browserStorage(), draft, { categories });
    if (stored) {
      setSaved(stored);
      setDraft(stored);
      setMessage({ kind: 'ok', text: 'Profil gespeichert.' });
    } else {
      setSaved({ ...draft });
      setMessage({ kind: 'warn', text: 'Dein Browser erlaubt kein Speichern. Das Profil gilt nur, bis du die Seite schließt.' });
    }
  }

  function handleDelete() {
    if (!confirm('Profil wirklich löschen? Es wird auf diesem Gerät entfernt und lässt sich nicht wiederherstellen.')) return;
    clearProfile(browserStorage());
    setSaved(emptyProfile());
    setDraft(emptyProfile());
    setMessage({ kind: 'ok', text: 'Profil gelöscht.' });
  }

  return (
    <div className="profil-page">
      <ProfileTabs />
      <div className="page-intro">
        <h1>Dein Profil</h1>
        <p className="hint">
          Wer du bist und wohin du willst. Daraus berechnen wir passende Events, später auch Jobs und Projekte. Das Profil
          liegt auf diesem Gerät
          {status === 'user' ? (
            <>
              ; im <Link to="/konto">Konto</Link> kannst du es verschlüsselt speichern.
            </>
          ) : (
            '.'
          )}{' '}
          <Link to="/datenschutz">Mehr dazu</Link>
        </p>
      </div>

      <section className="profile-style">
        <h2>Arbeitsstil</h2>
        {style ? (
          <p>
            <strong>{style.name}</strong> <span className="hint">{style.tagline}</span>{' '}
            <Link to="/fuer-dich/check">Check wiederholen</Link>
          </p>
        ) : (
          <p className="hint">
            Noch kein Ergebnis. <Link to="/fuer-dich/check">Arbeitsstil-Check starten</Link> (9 Fragen, etwa 2 Minuten).
          </p>
        )}
      </section>

      <CvImport draft={draft} onChange={change} categories={categories} />

      <ProfileEditor
        draft={draft}
        onChange={change}
        categories={categories}
        tags={tags}
        formats={formats}
        onSave={handleSave}
        onDelete={saved.updatedAt || hasContent(saved) ? handleDelete : null}
        canSave={hasContent(draft)}
      >
        <PersonalSections draft={draft} onChange={change} categories={categories} />
      </ProfileEditor>

      {message && (
        <p className={`profile-status ${message.kind === 'ok' ? 'profile-message' : 'hint'}`} role="status">
          {message.text}{' '}
          {message.kind === 'ok' && isActive(saved) && <Link to="/fuer-dich">Zu deinen Empfehlungen</Link>}
        </p>
      )}
    </div>
  );
}
