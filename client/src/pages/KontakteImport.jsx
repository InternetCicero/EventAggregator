import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import NetworkTabs from '../components/NetworkTabs';
import { useAuth } from '../lib/auth';
import { chunk, hashContacts, readContactFile } from '../lib/network/importers';
import IconButton from '../components/IconButton';
import { UserPlusIcon } from '../components/Icons';

// Netzwerk -> Kontakte importieren (Spec 2026-12-15-netzwerk-zielbild, Stufe J3): Datei lesen im Browser, nur Prüfwerte abgleichen
export default function KontakteImport() {
  const { status, refresh } = useAuth();
  const [read, setRead] = useState(null); // { contacts, source }
  const [matches, setMatches] = useState(null);
  const [vis, setVis] = useState(null);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  useEffect(() => {
    if (status === 'user') api.auth.visibility().then(setVis).catch(() => {});
  }, [status]);
  if (status !== 'user')
    return (
      <div className="event-list-page">
        <p>
          <Link to="/anmelden">Anmelden</Link>, um Kontakte zu importieren.
        </p>
      </div>
    );
  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setMatches(null);
    setMsg(null);
    try {
      setRead(await readContactFile(file));
    } catch (err) {
      setRead(null);
      setError(err.message || 'Die Datei konnte nicht gelesen werden.');
    }
  };
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const hashes = await hashContacts(read.contacts);
      const found = new Map();
      for (const part of chunk(hashes)) for (const m of (await api.auth.matchContacts(part)).items) found.set(m.publicId, m);
      setMatches([...found.values()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const connect = async (m) => {
    setError(null);
    try {
      await api.auth.connect(m.publicId);
      setMatches((list) => list.filter((x) => x.publicId !== m.publicId));
      setMsg(`Anfrage an ${m.displayName} gesendet.`);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  };
  const withMail = read?.contacts.filter((c) => c.emails.length).length ?? 0;
  const withLinkedin = read?.contacts.filter((c) => c.linkedin).length ?? 0;
  return (
    <div className="event-list-page">
      <NetworkTabs />
      <div className="page-intro">
        <h1>Kontakte importieren</h1>
        <p className="hint">Finde Leute, die du schon kennst und die hier Mitglied sind. Deine Kontaktliste bleibt in deinem Browser und wird nicht gespeichert.</p>
      </div>
      <section aria-labelledby="how">
        <h2 id="how" className="day-heading">
          So geht’s mit LinkedIn
        </h2>
        <ol className="import-steps">
          <li>Öffne LinkedIn und tippe auf dein Foto, dann auf „Einstellungen &amp; Datenschutz“.</li>
          <li>Wähle „Datenschutz“ und dann „Kopie deiner Daten herunterladen“ („Get a copy of your data“).</li>
          <li>Hake „Kontakte“ (Verbindungen) an und fordere das Archiv an. LinkedIn schickt dir nach einigen Minuten einen Download-Link per E-Mail.</li>
          <li>Lade die ZIP-Datei hier hoch. Du musst sie nicht entpacken.</li>
        </ol>
        <p className="hint">Die Menüs bei LinkedIn ändern sich ab und zu. Auch eine CSV-Datei (z. B. aus Google Kontakte oder Outlook) oder eine vCard-Datei (.vcf) funktioniert.</p>
      </section>
      <div className="toolbar">
        <label className="btn-file">
          <span className="visually-hidden">Datei mit Kontakten wählen</span>
          <input ref={input} type="file" accept=".zip,.csv,.vcf,text/csv,text/vcard" onChange={onFile} />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {msg && <p role="status">{msg}</p>}
      {read && (
        <section aria-live="polite">
          <p>
            <strong>{read.contacts.length}</strong> Kontakte aus {read.source} gelesen
            {read.contacts.length > 0 && ` (${withLinkedin} mit LinkedIn-Link, ${withMail} mit E-Mail-Adresse)`}. Sie bleiben in diesem Browser.
          </p>
          {read.contacts.length === 0 && <p className="hint">Darin war nichts, womit ein Abgleich geht. LinkedIn gibt E-Mail-Adressen oft nicht mit; wichtig ist die Spalte „URL“.</p>}
          {read.contacts.length > 0 && !matches && (
            <>
              <button type="button" onClick={run} disabled={busy}>
                {busy ? 'Gleiche ab …' : 'Mit Mitgliedern abgleichen'}
              </button>
              <p className="hint">Dabei gehen nur Prüfwerte (Hashes) von Adressen und LinkedIn-Links an den Server, keine Namen und keine Klartext-Adressen. Der Server speichert nichts davon. Gefunden wirst du nur, wenn du das selbst erlaubt hast.</p>
            </>
          )}
        </section>
      )}
      {matches && (
        <section>
          <h2 className="day-heading">Gefunden ({matches.length})</h2>
          {matches.length === 0 && <p className="hint">Niemand gefunden. Treffer gibt es nur bei Mitgliedern, die „auffindbar“ eingeschaltet haben. Du kannst es später mit einer neuen Datei wieder versuchen.</p>}
          <ul className="attendance-list">
            {matches.map((m) => (
              <li key={m.publicId}>
                <Link to={`/netzwerk/profil/${m.publicId}`}>{m.displayName}</Link> <span className="hint">Level {m.level}</span>
                <IconButton icon={UserPlusIcon} tone="primary" label={`Vernetzen mit ${m.displayName}`} onClick={() => connect(m)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {vis && !vis.discoverable && (
        <p className="hint">
          Andere finden dich nicht über ihre Kontaktliste, solange du das nicht erlaubst. Das stellst du unter <Link to="/sichtbarkeit">Sichtbarkeit</Link> ein.
        </p>
      )}
    </div>
  );
}
