import { useState } from 'react';
import { createPortal } from 'react-dom';
import './eventSearch.css';
import FilterSheet from './FilterSheet';
import { FilterIcon, SearchIcon } from './Icons';
import { RANGE_LABELS, activeFilterCount, hasAnyFilter, matchingRange, rangeDates, removeFilter, toggleIn } from '../lib/eventFilters';

const FORMAT_LABELS = { onsite: 'Vor Ort', online: 'Online', hybrid: 'Hybrid' };

function formatDay(iso) {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

// Gesetzte Filter, die nicht in der Schnellleiste stehen, als entfernbare Chips
function activeChips(f) {
  const chips = [];
  if (f.from || f.to) {
    if (!matchingRange(f.from, f.to)) chips.push({ key: 'range', text: `${f.from ? formatDay(f.from) : '…'} bis ${f.to ? formatDay(f.to) : '…'}` });
  }
  if (f.format) chips.push({ key: 'format', text: FORMAT_LABELS[f.format] || f.format });
  if (f.ort) chips.push({ key: 'ort', text: f.ort });
  if (f.source) chips.push({ key: 'source', text: `Quelle: ${f.source}` });
  for (const t of f.tags) chips.push({ key: `tag:${t}`, text: `#${t}` });
  return chips;
}

// Suche, Schnellauswahl und Filterfenster der Event-Übersicht.
// compact: Kartenansicht, nur Suchfeld und Filterknopf in der Glasleiste.
export default function EventSearch({ filters, onChange, onReset, facets, categoryList, resultCount, compact = false, children }) {
  const [open, setOpen] = useState(false);
  const count = activeFilterCount(filters);
  const range = matchingRange(filters.from, filters.to);
  const chips = activeChips(filters);

  const searchRow = (
    <div className="es-row">
      <label className="es-search">
        <SearchIcon />
        <input
          type="search"
          aria-label="Suche nach Titel, Ort, Beschreibung"
          placeholder="Suche nach Titel, Ort, Beschreibung…"
          value={filters.search}
          onChange={(e) => onChange({ ...filters, search: e.target.value })}
        />
      </label>
      <button type="button" className={count > 0 ? 'es-filter-btn is-set' : 'es-filter-btn'} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={count > 0 ? `Filter, ${count} gesetzt` : 'Filter'}>
        <FilterIcon />
        <span>Filter</span>
        {count > 0 && <span className="es-count">{count}</span>}
      </button>
    </div>
  );

  // Im Body, damit Glasflächen (backdrop-filter) das Fenster nicht einschließen
  const sheet = createPortal(
    <FilterSheet
      open={open}
      onClose={() => setOpen(false)}
      filters={filters}
      onChange={onChange}
      facets={facets}
      categoryList={categoryList}
      resultCount={resultCount}
      onReset={onReset}
    />,
    document.body,
  );

  if (compact) {
    return (
      <>
        {searchRow}
        {children}
        {sheet}
      </>
    );
  }

  return (
    <div className="es">
      {searchRow}
      <div className="es-quick" role="group" aria-label="Schnellauswahl">
        {Object.entries(RANGE_LABELS).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={range === key ? 'es-chip is-active' : 'es-chip'}
            aria-pressed={range === key}
            onClick={() => onChange({ ...filters, ...(range === key ? { from: '', to: '' } : rangeDates(key)) })}
          >
            {label}
          </button>
        ))}
        <span className="es-sep" aria-hidden="true" />
        {categoryList.map((c) => {
          const active = filters.categories.includes(c);
          const n = facets.categories.get(c) || 0;
          return (
            <button key={c} type="button" className={active ? 'es-chip is-active' : 'es-chip'} aria-pressed={active} disabled={!active && n === 0} onClick={() => onChange({ ...filters, categories: toggleIn(filters.categories, c) })}>
              {c}
            </button>
          );
        })}
      </div>
      <div className="es-summary">
        <span className="es-result">{resultCount === null ? 'Lädt …' : `${resultCount} ${resultCount === 1 ? 'Event' : 'Events'}`}</span>
        {chips.map((c) => (
          <button key={c.key} type="button" className="filter-chip" onClick={() => onChange(removeFilter(filters, c.key))} aria-label={`Filter entfernen: ${c.text}`}>
            {c.text}
            <span aria-hidden="true"> ×</span>
          </button>
        ))}
        {hasAnyFilter(filters) && (
          <button type="button" className="filter-reset" onClick={onReset}>
            Zurücksetzen
          </button>
        )}
      </div>
      {sheet}
    </div>
  );
}
