import { useEffect, useState } from 'react';
import { api } from '../api';
import { httpHref } from '../lib/safeUrl';
import JobsAdmin from '../components/admin/JobsAdmin';
import CompaniesAdmin from '../components/admin/CompaniesAdmin';
import StatsAdmin from '../components/admin/StatsAdmin';
import AccessAdmin from '../components/admin/AccessAdmin';
import ModerationAdmin from '../components/admin/ModerationAdmin';

const TABS = [
  { key: 'events', label: 'Events' },
  { key: 'jobs', label: 'Stellen' },
  { key: 'companies', label: 'Firmen' },
  { key: 'stats', label: 'Statistik' },
  { key: 'access', label: 'Konten' },
  { key: 'moderation', label: 'Meldungen' },
];

function LoginForm({ onLogin }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      await api.admin.login(user, pass);
      onLogin();
    } catch {
      setError('Login fehlgeschlagen. Nutzername/Passwort prüfen.');
    }
  }

  return (
    <form className="admin-login" onSubmit={handleSubmit}>
      <h1>Admin-Login</h1>
      <label>
        Nutzername
        <input value={user} onChange={(e) => setUser(e.target.value)} required />
      </label>
      <label>
        Passwort
        <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} required />
      </label>
      <button type="submit">Einloggen</button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}

const BULK_LABELS = {
  approve: 'freigeben',
  reject: 'ablehnen',
  delete: 'löschen',
  merge: 'zusammenführen',
  'not-duplicate': 'als Kein Duplikat markieren',
};

// "manual" ist der interne Quellenname für Einreichungen über das Formular.
const sourceLabel = (source) => (source === 'manual' ? 'Manuell eingereicht' : source);

function PendingQueue() {
  const [status, setStatus] = useState('pending');
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  function reload() {
    setLoading(true);
    setSelected(new Set());
    api.admin
      .getEvents(status, onlyDuplicates)
      .then(setEvents)
      .finally(() => setLoading(false));
  }

  useEffect(reload, [status, onlyDuplicates]);

  const hasMarked = events.some((e) => e.duplicate_of && e.status !== 'rejected');
  const allSelected = events.length > 0 && selected.size === events.length;
  const someSelected = selected.size > 0 && !allSelected;

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(events.map((e) => e.id)));
  }

  async function runBulk(action) {
    if (selected.size === 0) return;
    const label = BULK_LABELS[action];
    if (action === 'delete' && !confirm(`${selected.size} Event(s) wirklich löschen?`)) return;
    if (
      action === 'merge' &&
      !confirm(
        `${selected.size} Event(s) werden abgelehnt und mit ihrer Quelle als "Auch bei" an ihr jeweiliges Original angehängt. Fortfahren?`,
      )
    ) {
      return;
    }

    setBulkBusy(true);
    try {
      const result = await api.admin.bulkAction([...selected], action);
      if (action === 'merge') {
        const skipped = result.skipped || [];
        const lines = skipped.map((s) => `- ${s.title || `#${s.id}`}: ${s.reason}`);
        alert(
          `${result.affected} zusammengeführt, ${skipped.length} übersprungen.` +
            (lines.length ? `\n\nÜbersprungen:\n${lines.join('\n')}` : ''),
        );
      }
      reload();
    } catch (err) {
      alert(`Sammel-Aktion "${label}" fehlgeschlagen: ${err.message}`);
    } finally {
      setBulkBusy(false);
    }
  }

  async function mergeOne(e) {
    const ok = confirm(
      `„${e.title}“ (${sourceLabel(e.source)}) wird abgelehnt und als "Auch bei" an „${e.duplicate_of_title}“ (${sourceLabel(e.duplicate_of_source)}) angehängt. Fortfahren?`,
    );
    if (!ok) return;
    try {
      await api.admin.mergeEvent(e.id);
      reload();
    } catch (err) {
      alert(`Zusammenführen nicht möglich: ${err.message}`);
      reload();
    }
  }

  async function notDuplicate(e) {
    try {
      await api.admin.notDuplicate(e.id);
      reload();
    } catch (err) {
      alert(`Fehlgeschlagen: ${err.message}`);
    }
  }

  return (
    <section>
      <div className="section-header">
        <h2>Events</h2>
        <div className="section-header-filters">
          <label className="checkbox-label">
            <input type="checkbox" checked={onlyDuplicates} onChange={(e) => setOnlyDuplicates(e.target.checked)} />
            Nur mögliche Duplikate
          </label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending">Ausstehend</option>
            <option value="approved">Freigegeben</option>
            <option value="rejected">Abgelehnt</option>
          </select>
        </div>
      </div>

      {events.length > 0 && (
        <div className="bulk-bar">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={allSelected}
              ref={(el) => el && (el.indeterminate = someSelected)}
              onChange={toggleAll}
            />
            {selected.size > 0 ? `${selected.size} ausgewählt` : 'Alle auswählen'}
          </label>
          <div className="bulk-bar-actions">
            {status !== 'approved' && (
              <button disabled={selected.size === 0 || bulkBusy} onClick={() => runBulk('approve')}>
                Ausgewählte freigeben
              </button>
            )}
            {status !== 'rejected' && (
              <button
                className="btn-ghost"
                disabled={selected.size === 0 || bulkBusy}
                onClick={() => runBulk('reject')}
              >
                Ausgewählte ablehnen
              </button>
            )}
            {hasMarked && status !== 'rejected' && (
              <>
                <button disabled={selected.size === 0 || bulkBusy} onClick={() => runBulk('merge')}>
                  Ausgewählte zusammenführen
                </button>
                <button
                  className="btn-ghost"
                  disabled={selected.size === 0 || bulkBusy}
                  onClick={() => runBulk('not-duplicate')}
                >
                  Kein Duplikat
                </button>
              </>
            )}
            <button
              className="btn-danger"
              disabled={selected.size === 0 || bulkBusy}
              onClick={() => runBulk('delete')}
            >
              Ausgewählte löschen
            </button>
          </div>
        </div>
      )}

      {loading && <p className="hint">Lädt…</p>}
      {!loading && events.length === 0 && <p className="hint">Keine Events in diesem Status.</p>}
      <table className="admin-table">
        <thead>
          <tr>
            <th className="admin-table-checkbox"></th>
            <th>Titel</th>
            <th>Kategorie</th>
            <th>Start</th>
            <th>Quelle</th>
            <th>Aktionen</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id} className={selected.has(e.id) ? 'is-selected' : undefined}>
              <td className="admin-table-checkbox">
                <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggleOne(e.id)} />
              </td>
              <td>
                {e.title}
                {e.duplicate_of && (
                  <div className="duplicate-hint">
                    Mögliches Duplikat von „{e.duplicate_of_title}“ ({sourceLabel(e.duplicate_of_source)})
                  </div>
                )}
              </td>
              <td>{e.category}</td>
              <td>{e.start_date}</td>
              <td>
                {e.source}
                {e.also_listed?.length > 0 && (
                  <div className="duplicate-hint">Auch bei: {e.also_listed.map((l) => sourceLabel(l.source)).join(', ')}</div>
                )}
              </td>
              <td className="admin-actions">
                {e.duplicate_of && status !== 'rejected' && (
                  <>
                    <button onClick={() => mergeOne(e)}>Zusammenführen</button>
                    <button className="btn-ghost" onClick={() => notDuplicate(e)}>
                      Kein Duplikat
                    </button>
                  </>
                )}
                {status !== 'approved' && (
                  <button onClick={() => api.admin.approve(e.id).then(reload)}>Freigeben</button>
                )}
                {status !== 'rejected' && (
                  <button className="btn-ghost" onClick={() => api.admin.reject(e.id).then(reload)}>
                    Ablehnen
                  </button>
                )}
                <button
                  className="btn-danger"
                  onClick={() => {
                    if (confirm('Event wirklich löschen?')) api.admin.deleteEvent(e.id).then(reload);
                  }}
                >
                  Löschen
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const emptySource = {
  name: '',
  base_url: '',
  list_url: '',
  item_selector: '',
  title_selector: '',
  date_selector: '',
  location_selector: '',
  link_selector: '',
  link_attr: 'href',
  description_selector: '',
  category: 'Sonstiges',
  default_tags: '',
  render_js: false,
  next_selector: '',
  max_pages: 1,
};

function SourceManager() {
  const [sources, setSources] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(emptySource);
  const [editingId, setEditingId] = useState(null);
  const [runResults, setRunResults] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState('');

  function reload() {
    api.admin.getSources().then(setSources);
  }

  useEffect(() => {
    reload();
    api.getCategories().then(setCategories);
  }, []);

  function startCreate() {
    setEditingId(null);
    setForm(emptySource);
    setShowForm(true);
  }

  function startEdit(source) {
    setEditingId(source.id);
    setForm({
      name: source.name,
      base_url: source.base_url,
      list_url: source.list_url,
      item_selector: source.item_selector,
      title_selector: source.title_selector,
      date_selector: source.date_selector || '',
      location_selector: source.location_selector || '',
      link_selector: source.link_selector || '',
      link_attr: source.link_attr || 'href',
      description_selector: source.description_selector || '',
      category: source.category,
      default_tags: source.default_tags || '',
      render_js: !!source.render_js,
      next_selector: source.next_selector || '',
      max_pages: source.max_pages || 1,
    });
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptySource);
    setFormError('');
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    try {
      if (editingId) {
        await api.admin.updateSource(editingId, form);
      } else {
        await api.admin.createSource(form);
      }
      cancelForm();
      reload();
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function handleRun(id) {
    setRunResults((r) => ({ ...r, [id]: 'läuft…' }));
    try {
      const result = await api.admin.runSource(id);
      setRunResults((r) => ({
        ...r,
        [id]: `${result.inserted} neu, ${result.skipped} Duplikate, ${result.failed} Fehler (von ${result.total})`,
      }));
      reload();
    } catch (err) {
      setRunResults((r) => ({ ...r, [id]: `Fehler: ${err.message}` }));
    }
  }

  return (
    <section>
      <div className="section-header">
        <h2>Automatische Quellen</h2>
        <div>
          <button
            className="btn-ghost"
            onClick={async () => {
              const results = await api.admin.runAllSources();
              alert(
                results
                  .map((r) => `${r.source}: ${r.error ? r.error : `${r.inserted} neu`}`)
                  .join('\n')
              );
              reload();
            }}
          >
            Alle jetzt ausführen
          </button>
          <button onClick={showForm ? cancelForm : startCreate}>
            {showForm ? 'Abbrechen' : '+ Neue Quelle'}
          </button>
        </div>
      </div>

      {showForm && (
        <form className="source-form" onSubmit={handleSave}>
          <p className="hint">
            {editingId
              ? 'Quelle bearbeiten.'
              : 'Konfiguriere CSS-Selektoren für eine Event-Listing-Seite.'}{' '}
            Die Selektoren wirken relativ zu jedem gefundenen Listen-Element (item_selector).
          </p>
          <div className="form-row">
            <label>
              Name *
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label>
              Kategorie (Standard für alle Events dieser Quelle)
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="form-row">
            <label>
              Basis-URL * (für relative Links)
              <input
                required
                placeholder="https://example.com"
                value={form.base_url}
                onChange={(e) => setForm({ ...form, base_url: e.target.value })}
              />
            </label>
            <label>
              Listen-URL * (Seite mit der Event-Übersicht)
              <input
                required
                placeholder="https://example.com/events"
                value={form.list_url}
                onChange={(e) => setForm({ ...form, list_url: e.target.value })}
              />
            </label>
          </div>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={form.render_js}
              onChange={(e) => setForm({ ...form, render_js: e.target.checked })}
            />
            Seite lädt Events per JavaScript nach (Headless-Browser zum Rendern nutzen)
          </label>
          <div className="form-row">
            <label>
              Nächste-Seite-Selektor (optional, Knopf zum Weiterblättern, braucht das Häkchen oben)
              <input
                placeholder='z. B. [aria-label="Go to next page"]'
                value={form.next_selector}
                onChange={(e) => setForm({ ...form, next_selector: e.target.value })}
              />
            </label>
            <label>
              Max. Seiten (1–50)
              <input
                type="number"
                min="1"
                max="50"
                value={form.max_pages}
                onChange={(e) => setForm({ ...form, max_pages: e.target.value })}
              />
            </label>
          </div>
          <label>
            Item-Selector * (ein CSS-Selektor pro Event-Eintrag, z. B. ".event-item")
            <input
              required
              value={form.item_selector}
              onChange={(e) => setForm({ ...form, item_selector: e.target.value })}
            />
          </label>
          <div className="form-row">
            <label>
              Titel-Selector *
              <input
                required
                value={form.title_selector}
                onChange={(e) => setForm({ ...form, title_selector: e.target.value })}
              />
            </label>
            <label>
              Datum-Selector (optional, liest text/datetime/content-Attribut)
              <input
                value={form.date_selector}
                onChange={(e) => setForm({ ...form, date_selector: e.target.value })}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              Ort-Selector (optional)
              <input
                value={form.location_selector}
                onChange={(e) => setForm({ ...form, location_selector: e.target.value })}
              />
            </label>
            <label>
              Beschreibung-Selector (optional)
              <input
                value={form.description_selector}
                onChange={(e) => setForm({ ...form, description_selector: e.target.value })}
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              Link-Selector (optional, sonst ganzes Item als Link)
              <input
                value={form.link_selector}
                onChange={(e) => setForm({ ...form, link_selector: e.target.value })}
              />
            </label>
            <label>
              Link-Attribut
              <input
                value={form.link_attr}
                onChange={(e) => setForm({ ...form, link_attr: e.target.value })}
              />
            </label>
          </div>
          <label>
            Standard-Tags (mit Komma getrennt)
            <input
              value={form.default_tags}
              onChange={(e) => setForm({ ...form, default_tags: e.target.value })}
            />
          </label>
          {formError && <p className="error">Fehler: {formError}</p>}
          <button type="submit">{editingId ? 'Änderungen speichern' : 'Quelle speichern'}</button>
        </form>
      )}

      <table className="admin-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Kategorie</th>
            <th>Listen-URL</th>
            <th>Letzter Lauf</th>
            <th>Aktionen</th>
          </tr>
        </thead>
        <tbody>
          {sources.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td>{s.category}</td>
              <td className="admin-url">
                <a href={httpHref(s.list_url)} target="_blank" rel="noopener noreferrer">
                  {s.list_url}
                </a>
              </td>
              <td>
                {s.last_run_at ? `${s.last_run_at} — ${s.last_run_status}` : 'noch nie'}
                {runResults[s.id] && <div className="hint">{runResults[s.id]}</div>}
              </td>
              <td className="admin-actions">
                <button onClick={() => handleRun(s.id)}>Jetzt ausführen</button>
                <button className="btn-ghost" onClick={() => startEdit(s)}>
                  Bearbeiten
                </button>
                <button
                  className="btn-danger"
                  onClick={() => {
                    if (confirm('Quelle wirklich löschen?')) api.admin.deleteSource(s.id).then(reload);
                  }}
                >
                  Löschen
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function AdminDashboard() {
  const [loggedIn, setLoggedIn] = useState(api.admin.isLoggedIn());
  const [tab, setTab] = useState('events');

  if (!loggedIn) {
    return <LoginForm onLogin={() => setLoggedIn(true)} />;
  }

  return (
    <div className="admin-page">
      <div className="section-header">
        <h1>Admin-Bereich</h1>
        <button
          className="btn-ghost"
          onClick={() => {
            api.admin.logout();
            setLoggedIn(false);
          }}
        >
          Ausloggen
        </button>
      </div>
      <div className="mode-switch admin-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={tab === t.key ? 'mode-btn active' : 'mode-btn'}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'events' && (
        <>
          <PendingQueue />
          <SourceManager />
        </>
      )}
      {tab === 'jobs' && <JobsAdmin />}
      {tab === 'companies' && <CompaniesAdmin />}
      {tab === 'stats' && <StatsAdmin />}
      {tab === 'access' && <AccessAdmin />}
      {tab === 'moderation' && <ModerationAdmin />}
    </div>
  );
}
