import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import ProfileTabs from '../components/ProfileTabs';
import IconButton from '../components/IconButton';
import { UndoIcon } from '../components/Icons';
import { useAuth } from '../lib/auth';
import { GOAL_KINDS, loadProfile } from '../lib/matching/profile';
import { TYPES } from '../lib/check/types';

const EMPTY = { displayName: '', bio: '', studySubject: '', city: '', styleType: '', goalKinds: [] };

// "Ich" -> Sichtbarkeit: öffentliches Profil und getrennte Freigaben. Alles ist privat, bis du es ausdrücklich freigibst.
export default function Sichtbarkeit() {
  const { status } = useAuth();
  const [vis, setVis] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [blocks, setBlocks] = useState([]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [linkedin, setLinkedin] = useState('');

  useEffect(() => {
    if (status !== 'user') return;
    let live = true;
    Promise.all([api.auth.visibility(), api.auth.blocks()])
      .then(([v, b]) => {
        if (!live) return;
        setVis(v);
        setLinkedin(v.linkedinUrl || '');
        setBlocks(b.items);
        if (v.profile) setForm({ ...EMPTY, ...v.profile, styleType: v.profile.styleType || '' });
        else {
          const local = loadProfile(window.localStorage);
          setForm({ ...EMPTY, styleType: local?.style?.type || '', studySubject: local?.study?.[0]?.subject || '' });
        }
      })
      .catch((e) => live && setMsg(e.message));
    return () => {
      live = false;
    };
  }, [status]);

  if (status !== 'user')
    return (
      <div className="event-list-page">
        <ProfileTabs />
        <h1>Sichtbarkeit</h1>
        <p>
          <Link to="/anmelden">Anmelden</Link>, um ein öffentliches Profil anzulegen. Ohne Konto bleibt alles auf deinem Gerät.
        </p>
      </div>
    );

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleKind = (k) => setForm((f) => ({ ...f, goalKinds: f.goalKinds.includes(k) ? f.goalKinds.filter((x) => x !== k) : f.goalKinds.length < 3 ? [...f.goalKinds, k] : f.goalKinds }));

  async function run(fn, ok) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const reload = async () => setVis(await api.auth.visibility());
  const saveProfile = (e) => {
    e.preventDefault();
    return run(async () => {
      const r = await api.auth.savePublicProfile({ ...form, styleType: form.styleType || null });
      setVis({ ...r.visibility, profile: r.profile });
    }, 'Profil gespeichert. Sichtbar wird es erst, wenn du es unten freigibst.');
  };
  const current = () => ({
    showProfile: vis.showProfile,
    showAttendance: vis.showAttendance,
    showLeaderboard: vis.showLeaderboard,
    showLeaderboardContacts: vis.showLeaderboardContacts,
    linkedinVisible: vis.linkedinVisible,
  });
  const setFlag = (flag) => (e) =>
    run(async () => {
      const next = { ...current(), [flag]: e.target.checked };
      // Beim ersten Veröffentlichen ist „Rangliste nur für Kontakte“ vorgeschlagen (Spec 2026-12-15-netzwerk-zielbild, Entscheidung 4)
      if (flag === 'showProfile' && e.target.checked && !vis.showProfile && !vis.showLeaderboard && !vis.showLeaderboardContacts) next.showLeaderboardContacts = true;
      setVis({ ...(await api.auth.setVisibility(next)), profile: vis.profile });
    }, 'Gespeichert.');
  // Rangliste: nicht · nur Kontakte · alle
  const board = vis ? (vis.showLeaderboard ? 'alle' : vis.showLeaderboardContacts ? 'kontakte' : 'nicht') : 'nicht';
  const setBoard = (value) =>
    run(async () => {
      const next = { ...current(), showLeaderboard: value === 'alle', showLeaderboardContacts: value !== 'nicht' };
      setVis({ ...(await api.auth.setVisibility(next)), profile: vis.profile });
    }, 'Gespeichert.');
  const setDiscoverable = (e) =>
    run(async () => {
      await api.auth.setDiscoverable(e.target.checked);
      setVis({ ...(await api.auth.visibility()), profile: vis.profile });
    }, e.target.checked ? 'Du bist jetzt über Kontaktlisten auffindbar.' : 'Du bist nicht mehr über Kontaktlisten auffindbar.');
  const setReachable = (e) =>
    run(async () => {
      await api.auth.setReachable(e.target.checked);
      setVis({ ...(await api.auth.visibility()), profile: vis.profile });
    }, e.target.checked ? 'Du bist jetzt über gemeinsame Kontakte erreichbar.' : 'Du bist nicht mehr über gemeinsame Kontakte erreichbar.');
  const saveLinkedin = (e) => {
    e.preventDefault();
    return run(async () => {
      const r = await api.auth.setLinkedin(linkedin.trim());
      setLinkedin(r.linkedinUrl || '');
      setVis(await api.auth.visibility());
    }, linkedin.trim() ? 'LinkedIn-Adresse gespeichert. Sichtbar wird sie erst, wenn du sie freigibst.' : 'LinkedIn-Adresse gelöscht.');
  };
  const remove = () =>
    run(async () => {
      await api.auth.deletePublicProfile();
      setForm(EMPTY);
      await reload();
    }, 'Öffentliches Profil gelöscht, alles ist wieder privat.');
  const unblock = (publicId) => run(async () => {
      await api.auth.unblock(publicId);
      setBlocks((await api.auth.blocks()).items);
    }, 'Blockierung aufgehoben.');

  return (
    <div className="event-list-page form-page">
      <ProfileTabs />
      <div className="page-intro">
        <h1>Sichtbarkeit</h1>
        <p className="hint">Dein Konto und dein Profil in diesem Gerät bleiben privat. Veröffentlicht wird nur, was du hier eingibst, und nur nach deiner Freigabe.</p>
      </div>
      <form onSubmit={saveProfile} className="visibility-form">
        <h2 className="day-heading">Öffentliches Profil</h2>
        <label className="filter-field">
          <span className="filter-label">Anzeigename (2–30 Zeichen, gern ein Pseudonym)</span>
          <input value={form.displayName} maxLength={30} required onChange={set('displayName')} />
        </label>
        <label className="filter-field">
          <span className="filter-label">Kurztext (höchstens 160 Zeichen)</span>
          <textarea value={form.bio} maxLength={160} rows={3} onChange={set('bio')} />
        </label>
        <label className="filter-field">
          <span className="filter-label">Studienfach (optional)</span>
          <input value={form.studySubject} maxLength={60} onChange={set('studySubject')} />
        </label>
        <label className="filter-field">
          <span className="filter-label">Stadt (optional)</span>
          <input value={form.city} maxLength={60} onChange={set('city')} />
        </label>
        <label className="filter-field">
          <span className="filter-label">Arbeitstyp (optional)</span>
          <select value={form.styleType} onChange={set('styleType')}>
            <option value="">keiner</option>
            {TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="filter-field">
          <legend className="filter-label">Was suchst du? (höchstens 3, optional)</legend>
          {GOAL_KINDS.map((k) => (
            <label key={k} className="check-row">
              <input type="checkbox" checked={form.goalKinds.includes(k)} onChange={() => toggleKind(k)} /> {k}
            </label>
          ))}
        </fieldset>
        <p className="hint">Keine E-Mail-Adressen, Telefonnummern oder Links. Andere sehen zusätzlich dein Level.</p>
        <div className="profile-actions">
          <button type="submit" disabled={busy}>
            Profil speichern
          </button>
          {vis?.hasProfile && (
            <button type="button" className="btn-ghost" disabled={busy} onClick={remove}>
              Profil löschen
            </button>
          )}
        </div>
      </form>

      {vis && (
        <section className="visibility-flags">
          <h2 className="day-heading">Wer darf was sehen?</h2>
          {!vis.hasProfile && <p className="hint">Speichere zuerst dein Profil, dann kannst du es freigeben.</p>}
          <label className="check-row">
            <input type="checkbox" checked={vis.showProfile} disabled={!vis.hasProfile || busy} onChange={setFlag('showProfile')} /> Mein Profil ist für angemeldete Mitglieder sichtbar
          </label>
          <label className="check-row">
            <input type="checkbox" checked={vis.showAttendance} disabled={!vis.showProfile || busy} onChange={setFlag('showAttendance')} /> Ich erscheine bei Events unter „Wer ist dabei“
          </label>
          <fieldset className="visibility-radios" disabled={!vis.showProfile || busy}>
            <legend className="filter-label">Rangliste</legend>
            <label className="check-row">
              <input type="radio" name="board" checked={board === 'nicht'} onChange={() => setBoard('nicht')} /> Ich erscheine nicht
            </label>
            <label className="check-row">
              <input type="radio" name="board" checked={board === 'kontakte'} onChange={() => setBoard('kontakte')} /> Nur meine Kontakte sehen mich
            </label>
            <label className="check-row">
              <input type="radio" name="board" checked={board === 'alle'} onChange={() => setBoard('alle')} /> Alle Mitglieder sehen mich
            </label>
          </fieldset>
          <form className="linkedin-field" onSubmit={saveLinkedin}>
            <label className="filter-field">
              <span className="filter-label">Dein LinkedIn-Profil (optional)</span>
              <input type="url" value={linkedin} maxLength={150} placeholder="https://www.linkedin.com/in/dein-name" onChange={(e) => setLinkedin(e.target.value)} />
            </label>
            <button type="submit" disabled={busy}>
              LinkedIn speichern
            </button>
          </form>
          <label className="check-row">
            <input type="checkbox" checked={Boolean(vis.linkedinVisible)} disabled={!vis.showProfile || !vis.linkedinUrl || busy} onChange={setFlag('linkedinVisible')} /> Nur Verbundene sehen den Link zu meinem LinkedIn-Profil
          </label>
          <label className="check-row">
            <input type="checkbox" checked={Boolean(vis.discoverable)} disabled={!vis.showProfile || busy} onChange={setDiscoverable} /> Andere dürfen mich über ihre importierte Kontaktliste finden
          </label>
          <p className="hint">
            Wer meine E-Mail-Adresse oder meinen LinkedIn-Link schon kennt, sieht mich dann als Treffer und kann mir eine Anfrage schicken. Verglichen werden nur Prüfwerte, nie die Adresse selbst. Standard: aus.
          </p>
          <label className="check-row">
            <input type="checkbox" checked={Boolean(vis.reachable)} disabled={!vis.showProfile || busy} onChange={setReachable} /> Über gemeinsame Kontakte erreichbar
          </label>
          <p className="hint">Dann sehen Mitglieder, die das auch eingeschaltet haben, bei mir „Gemeinsame Kontakte“ und können sich von einem Kontakt vorstellen lassen. Standard: aus.</p>
          {vis.profile?.hiddenByAdmin && <p className="hint">Dein Profil wurde vom Betreiber ausgeblendet.</p>}
          {vis.profile?.publicId && vis.showProfile && (
            <p>
              <Link to={`/netzwerk/profil/${vis.profile.publicId}`}>So sehen andere dein Profil</Link>
            </p>
          )}
        </section>
      )}

      <section>
        <h2 className="day-heading">Blockierte Mitglieder ({blocks.length})</h2>
        {blocks.length === 0 && <p className="hint">Niemand blockiert.</p>}
        <ul className="attendance-list">
          {blocks.map((b) => (
            <li key={b.publicId} className="contact-row">
              <div className="contact-main">
                <strong>{b.displayName || 'Mitglied'}</strong>
              </div>
              <div className="row-actions">
                <IconButton icon={UndoIcon} label={`Blockierung aufheben: ${b.displayName || 'Mitglied'}`} onClick={() => unblock(b.publicId)} />
              </div>
            </li>
          ))}
        </ul>
      </section>
      {msg && (
        <p className="hint" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}
