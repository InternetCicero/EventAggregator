import { useEffect, useMemo, useRef, useState } from 'react';
import { CloseIcon } from './Icons';
import { RANGE_LABELS, activeFilterCount, matchingRange, rangeDates, toggleIn } from '../lib/eventFilters';
import { SOURCE_TAGS } from '../lib/tagFilter';

const FORMATS = [
  ['onsite', 'Vor Ort'],
  ['online', 'Online'],
  ['hybrid', 'Hybrid'],
];
const TAG_LIMIT = 14;
const CITY_LIMIT = 8;

function Group({ title, children }) {
  return (
    <fieldset className="fs-group">
      <legend>{title}</legend>
      {children}
    </fieldset>
  );
}

// Auswahl-Chip mit Zähler; Optionen ohne Treffer bleiben sichtbar, sind aber gedämpft
function Opt({ active, count, onClick, children }) {
  return (
    <button type="button" className={active ? 'fs-opt is-active' : 'fs-opt'} aria-pressed={active} onClick={onClick} disabled={!active && count === 0}>
      {children}
      {count !== undefined && <span className="fs-opt-count">{count}</span>}
    </button>
  );
}

// Alle Filter an einem Ort: auf dem Desktop ein Seitenfenster rechts, am Handy ein Fenster von unten.
// Jede Änderung gilt sofort, der Knopf unten zeigt die neue Trefferzahl.
export default function FilterSheet({ open, onClose, filters, onChange, facets, categoryList, resultCount, onReset }) {
  const panel = useRef(null);
  const [tagQuery, setTagQuery] = useState('');
  const set = (patch) => onChange({ ...filters, ...patch });

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    panel.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.classList.add('sheet-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('sheet-open');
      prev?.focus?.();
    };
  }, [open, onClose]);

  const cities = useMemo(() => {
    const all = [...facets.ort].filter(([name]) => name !== 'Online').sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'));
    const top = all.slice(0, CITY_LIMIT);
    if (filters.ort && filters.ort !== 'Online' && !top.some(([n]) => n === filters.ort)) top.push([filters.ort, facets.ort.get(filters.ort) || 0]);
    return top;
  }, [facets.ort, filters.ort]);

  const tags = useMemo(() => {
    const q = tagQuery.trim().toLowerCase();
    const all = [...facets.tags].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'de'));
    const missing = filters.tags.filter((t) => !facets.tags.has(t)).map((tag) => ({ tag, count: 0 }));
    if (q) return [...all, ...missing].filter((t) => t.tag.includes(q));
    const top = all.filter((t) => !SOURCE_TAGS.includes(t.tag)).slice(0, TAG_LIMIT);
    const shown = new Set(top.map((t) => t.tag));
    return [...top, ...[...all, ...missing].filter((t) => filters.tags.includes(t.tag) && !shown.has(t.tag))];
  }, [facets.tags, filters.tags, tagQuery]);

  const sources = [...facets.source].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'));
  const range = matchingRange(filters.from, filters.to);
  const count = activeFilterCount(filters);

  if (!open) return null;
  return (
    <div className="fs-root">
      <div className="fs-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="fs-panel glass" role="dialog" aria-modal="true" aria-label="Filter" tabIndex={-1} ref={panel}>
        <header className="fs-head">
          <h2>Filter</h2>
          <button type="button" className="icon-action" onClick={onClose} aria-label="Filter schließen" title="Schließen">
            <CloseIcon />
          </button>
        </header>

        <div className="fs-body">
          <Group title="Wann">
            <div className="fs-opts">
              {Object.entries(RANGE_LABELS).map(([key, label]) => (
                <Opt key={key} active={range === key} onClick={() => set(range === key ? { from: '', to: '' } : rangeDates(key))}>
                  {label}
                </Opt>
              ))}
            </div>
            <div className="fs-dates">
              <label>
                <span>Von</span>
                <input type="date" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
              </label>
              <label>
                <span>Bis</span>
                <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set({ to: e.target.value })} />
              </label>
            </div>
          </Group>

          <Group title="Wo">
            <div className="fs-opts">
              {FORMATS.map(([value, label]) => (
                <Opt key={value} active={filters.format === value} count={facets.format.get(value) || 0} onClick={() => set({ format: filters.format === value ? '' : value })}>
                  {label}
                </Opt>
              ))}
            </div>
            {cities.length > 0 && (
              <div className="fs-opts">
                {cities.map(([name, n]) => (
                  <Opt key={name} active={filters.ort === name} count={n} onClick={() => set({ ort: filters.ort === name ? '' : name })}>
                    {name}
                  </Opt>
                ))}
              </div>
            )}
          </Group>

          <Group title="Thema">
            <div className="fs-opts">
              {categoryList.map((c) => (
                <Opt key={c} active={filters.categories.includes(c)} count={facets.categories.get(c) || 0} onClick={() => set({ categories: toggleIn(filters.categories, c) })}>
                  {c}
                </Opt>
              ))}
            </div>
          </Group>

          {sources.length > 1 && (
            <Group title="Quelle">
              <div className="fs-opts">
                {sources.map(([name, n]) => (
                  <Opt key={name} active={filters.source === name} count={n} onClick={() => set({ source: filters.source === name ? '' : name })}>
                    {name}
                  </Opt>
                ))}
              </div>
            </Group>
          )}

          {(facets.tags.size > 0 || filters.tags.length > 0) && (
            <Group title="Schlagwörter">
              <input
                type="search"
                className="fs-search"
                placeholder="Schlagwort suchen"
                aria-label="Schlagwort suchen"
                value={tagQuery}
                onChange={(e) => setTagQuery(e.target.value)}
              />
              <div className="fs-opts" role="group" aria-label="Schlagwörter (mehrere wählbar)">
                {tags.map(({ tag, count: n }) => (
                  <Opt key={tag} active={filters.tags.includes(tag)} count={n} onClick={() => set({ tags: toggleIn(filters.tags, tag) })}>
                    {tag}
                  </Opt>
                ))}
                {tags.length === 0 && <span className="hint">Kein Schlagwort gefunden.</span>}
              </div>
            </Group>
          )}
        </div>

        <footer className="fs-foot">
          <button type="button" className="link-button" onClick={onReset} disabled={count === 0}>
            Zurücksetzen
          </button>
          <button type="button" onClick={onClose}>
            {resultCount === null ? 'Lädt …' : `${resultCount} ${resultCount === 1 ? 'Event' : 'Events'} anzeigen`}
          </button>
        </footer>
      </div>
    </div>
  );
}
