import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import CvImport from '../components/CvImport';
import PersonalSections from '../components/PersonalSections';
import ProfileEditor from '../components/ProfileEditor';
import ProfileTabs from '../components/ProfileTabs';
import { useAuth } from '../lib/auth';
import { TYPES } from '../lib/check/types';
import { completion } from '../lib/profile/summary';
import { EVENT_SYNCED, deleteRemoteProfile } from '../lib/profile/sync';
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
  const [open, setOpenMap] = useState(() => {
    const p = loadProfile(browserStorage());
    if (!hasContent(p)) return { interests: true }; // neues Profil: Interessen gleich offen
    return p.goals.length ? { goals: true } : {}; // mit Zielen: Schritte und Stand sind die Hauptsache
  });
  const setOpen = (id, value) => setOpenMap((o) => ({ ...o, [id]: value }));

  useEffect(() => {
    api.getCategories().then(setCategories).catch(() => {});
    api.getFormats().then(setFormats).catch(() => {});
    api.getTags().then(setTags).catch(() => {});
  }, []);

  // Abgleich mit dem Konto (components/ProfileSync.jsx): Stand von einem anderen Gerät übernehmen, Ergebnis des Sicherns anzeigen
  const draftRef = useRef(draft);
  const savedRef = useRef(saved);
  draftRef.current = draft;
  savedRef.current = saved;
  useEffect(() => {
    function onSynced(e) {
      const r = e.detail || {};
      if (r.source === 'pull' && r.changed && r.profile) {
        const untouched = JSON.stringify(draftRef.current) === JSON.stringify(savedRef.current);
        setSaved(r.profile);
        if (untouched) {
          setDraft(r.profile);
          setMessage({ kind: 'ok', text: 'Dein Profil aus dem Konto wurde geladen.' });
          if (!hasContent(savedRef.current)) setOpenMap(r.profile.goals.length ? { goals: true } : {});
        }
      } else if (r.source === 'push') {
        setMessage(
          r.ok
            ? { kind: 'ok', text: 'Profil gespeichert und im Konto gesichert.' }
            : { kind: 'warn', text: 'Profil auf diesem Gerät gespeichert, das Sichern im Konto hat nicht geklappt. Wir versuchen es beim nächsten Speichern erneut.' },
        );
      }
    }
    window.addEventListener(EVENT_SYNCED, onSynced);
    return () => window.removeEventListener(EVENT_SYNCED, onSynced);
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
      setMessage({ kind: 'ok', text: status === 'user' ? 'Profil gespeichert. Wird im Konto gesichert …' : 'Profil gespeichert.' });
    } else {
      setSaved({ ...draft });
      setMessage({ kind: 'warn', text: 'Dein Browser erlaubt kein Speichern. Das Profil gilt nur, bis du die Seite schließt.' });
    }
  }

  function handleDelete() {
    if (!confirm(`Profil wirklich löschen? Es wird auf diesem Gerät${status === 'user' ? ' und in deinem Konto' : ''} entfernt und lässt sich nicht wiederherstellen.`)) return;
    clearProfile(browserStorage());
    if (status === 'user') deleteRemoteProfile({ api, storage: browserStorage() });
    setSaved(emptyProfile());
    setDraft(emptyProfile());
    setOpenMap({ interests: true }); // wie bei einem neuen Profil
    setMessage({ kind: 'ok', text: 'Profil gelöscht.' });
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const { done, total } = completion(draft, Boolean(style));

  return (
    <div className="profil-page">
      <ProfileTabs />
      <div className="page-intro">
        <h1>Dein Profil</h1>
        <p className="hint">
          {status === 'user' ? (
            <>
              Wird automatisch verschlüsselt in deinem <Link to="/konto">Konto</Link> gesichert, damit es auf jedem Gerät da ist.
            </>
          ) : (
            <>
              Bleibt auf diesem Gerät. Mit einem <Link to="/anmelden">Konto</Link> kannst du es auf jedem Gerät nutzen.
            </>
          )}{' '}
          <Link to="/datenschutz">Mehr dazu</Link>
        </p>
      </div>

      <div className="profile-progress">
        <div className="profile-progress-bar" role="progressbar" aria-label="Profil ausgefüllt" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <span style={{ width: `${(done / total) * 100}%` }} />
        </div>
        <p className="hint">
          {done} von {total} Bereichen ausgefüllt
        </p>
      </div>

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
        open={open}
        setOpen={setOpen}
        dirty={dirty}
        status={
          message && {
            ...message,
            extra: message.kind === 'ok' && isActive(saved) ? <Link to="/fuer-dich">Zu deinen Empfehlungen</Link> : null,
          }
        }
      >
        <PersonalSections draft={draft} onChange={change} categories={categories} open={open} setOpen={setOpen} />
        <section className="pcard pcard-static profile-style">
          <div className="pcard-head">
            <h2>
              <span className="pcard-title">Arbeitsstil</span>
              {style ? <span className="pcard-summary">{style.name}</span> : null}
            </h2>
            <Link className="pcard-add" to="/fuer-dich/check">
              {style ? 'Check wiederholen' : 'Check starten (2 Min.)'}
            </Link>
          </div>
        </section>
      </ProfileEditor>
    </div>
  );
}
