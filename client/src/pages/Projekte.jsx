import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import NetworkTabs from '../components/NetworkTabs';
import { useAuth } from '../lib/auth';

export const PROJECT_CATEGORIES = ['Data', 'Tech', 'Marketing', 'Gründung', 'Forschung', 'Kultur', 'Sonstiges'];
const FORMATS = [['online', 'Online'], ['onsite', 'Vor Ort'], ['hybrid', 'Hybrid']];
const EMPTY = { title: '', description: '', category: 'Data', format: 'online', city: '', skills: '', maxMembers: 4 };

function NewProject({ onDone }) {
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setError(null);
    try {
      const r = await api.auth.createProject({ ...f, maxMembers: Number(f.maxMembers), skills: f.skills.split(',').map((s) => s.trim()).filter(Boolean) });
      onDone();
      navigate(`/netzwerk/projekte/${r.id}`);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <form onSubmit={submit} className="visibility-form" aria-label="Neues Projekt">
      <label className="filter-field">
        <span className="filter-label">Titel (4–80 Zeichen)</span>
        <input value={f.title} maxLength={80} required onChange={set('title')} />
      </label>
      <label className="filter-field">
        <span className="filter-label">Worum geht es? (20–800 Zeichen, keine Links oder Kontaktdaten)</span>
        <textarea value={f.description} maxLength={800} rows={4} required onChange={set('description')} />
      </label>
      <label className="filter-field">
        <span className="filter-label">Kategorie</span>
        <select value={f.category} onChange={set('category')}>
          {PROJECT_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span className="filter-label">Format</span>
        <select value={f.format} onChange={set('format')}>
          {FORMATS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span className="filter-label">Stadt (optional)</span>
        <input value={f.city} maxLength={40} onChange={set('city')} />
      </label>
      <label className="filter-field">
        <span className="filter-label">Gesuchte Fähigkeiten (mit Komma getrennt, höchstens 5)</span>
        <input value={f.skills} onChange={set('skills')} />
      </label>
      <label className="filter-field">
        <span className="filter-label">Gruppengröße mit dir (2–8)</span>
        <input type="number" min={2} max={8} value={f.maxMembers} onChange={set('maxMembers')} />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="profile-actions">
        <button type="submit">Projekt veröffentlichen</button>
      </div>
    </form>
  );
}

// Netzwerk -> Projekte: offene Projekte finden, eigene sehen, eines starten (Spec 2026-12-14-projekte-empfehlungen)
export default function Projekte() {
  const { status } = useAuth();
  const [scope, setScope] = useState('offen');
  const [category, setCategory] = useState('');
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (status !== 'user') return undefined;
    let live = true;
    api.auth.projects({ scope, category }).then((r) => live && (setItems(r.items), setError(null))).catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [status, scope, category, tick]);
  if (status !== 'user')
    return (
      <div className="event-list-page">
        <p>
          <Link to="/anmelden">Anmelden</Link>, um Projekte zu sehen.
        </p>
      </div>
    );
  return (
    <div className="event-list-page">
      <NetworkTabs />
      <div className="page-intro">
        <h1>Projekte</h1>
        <p className="hint">Gemeinsam etwas bauen, auswerten, gründen. Mitmachen und Posten geht mit freigegebenem Profil. Ein Abschluss zählt erst, wenn mindestens zwei Beteiligte ihn bestätigen.</p>
      </div>
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Ansicht">
          <button type="button" className={scope === 'offen' ? 'seg is-active' : 'seg'} aria-pressed={scope === 'offen'} onClick={() => setScope('offen')}>
            Offene Projekte
          </button>
          <button type="button" className={scope === 'meine' ? 'seg is-active' : 'seg'} aria-pressed={scope === 'meine'} onClick={() => setScope('meine')}>
            Meine Projekte
          </button>
        </div>
        {scope === 'offen' && (
          <label className="toolbar-field">
            <span className="filter-label">Kategorie</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Alle</option>
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="toolbar-main" onClick={() => setCreating((c) => !c)} aria-expanded={creating}>
          {creating ? 'Abbrechen' : 'Projekt starten'}
        </button>
      </div>
      {creating && <NewProject onDone={() => setTick((t) => t + 1)} />}
      {error && <p role="alert">{error}</p>}
      {items && items.length === 0 && <p className="hint">{scope === 'offen' ? 'Noch keine offenen Projekte.' : 'Du bist noch in keinem Projekt.'}</p>}
      <ul className="project-list">
        {items?.map((p) => (
          <li key={p.id} className="project-card">
            <h2>
              <Link to={`/netzwerk/projekte/${p.id}`}>{p.title}</Link>
            </h2>
            <p className="hint">
              {p.category} · {p.format === 'online' ? 'Online' : p.format === 'onsite' ? 'Vor Ort' : 'Hybrid'}
              {p.city ? ` · ${p.city}` : ''} · {p.members}/{p.maxMembers} dabei · {p.status === 'open' ? 'offen' : p.status === 'running' ? 'läuft' : p.status === 'done' ? 'abgeschlossen' : 'beendet'}
              {p.mine ? ` · ${p.mine === 'owner' ? 'dein Projekt' : p.mine === 'applied' ? 'beworben' : 'du bist dabei'}` : ''}
            </p>
            <p>{p.description.length > 160 ? `${p.description.slice(0, 160)} …` : p.description}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
