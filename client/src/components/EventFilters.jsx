import { useState } from 'react';
import { FilterSummary, FilterToggle, Segmented } from './FilterParts';
import TagBar from './TagBar';
import { CITIES } from '../lib/geo/cities';
import { matchingRange, rangeDates, RANGE_LABELS } from '../lib/eventFilters';

// Filterleiste für die Event-Übersicht, gleicher Aufbau wie bei den Jobs:
// Suche, Kategorie und Tags immer sichtbar, Zeitraum und Format aufklappbar.
// Die Tags liegen nicht in `filters`, sondern in der Adresse (siehe EventList).

const ADVANCED_KEYS = ['from', 'to', 'format', 'ort'];

function formatDay(iso) {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function chipLabels(filters, formats, selectedTags) {
  const chips = [];
  const add = (key, text) => chips.push({ key, text });
  if (filters.search) add('search', `„${filters.search}“`);
  if (filters.category) add('category', filters.category);
  const range = matchingRange(filters.from, filters.to);
  if (range) add('range', RANGE_LABELS[range]);
  else {
    if (filters.from) add('from', `ab ${formatDay(filters.from)}`);
    if (filters.to) add('to', `bis ${formatDay(filters.to)}`);
  }
  if (filters.format) add('format', formats.find((f) => f.value === filters.format)?.label || filters.format);
  if (filters.ort) add('ort', `Ort: ${filters.ort}`);
  for (const t of selectedTags) add(`tag:${t}`, `#${t}`);
  return chips;
}

export default function EventFilters({ filters, onChange, categories, formats, tagCounts, selectedTags, onToggleTag, onReset, resultCount, hideSearch = false }) {
  const [open, setOpen] = useState(false);
  const set = (key, value) => onChange({ ...filters, [key]: value });
  const advancedCount =
    ADVANCED_KEYS.filter((k) => filters[k]).length - (filters.from && filters.to && matchingRange(filters.from, filters.to) ? 1 : 0);
  const chips = chipLabels(filters, formats, selectedTags);
  const formatOptions = Object.fromEntries(formats.map((f) => [f.value, f.label]));

  function remove(key) {
    if (key.startsWith('tag:')) onToggleTag(key.slice(4));
    else if (key === 'range') onChange({ ...filters, from: '', to: '' });
    else set(key, '');
  }

  function setRange(range) {
    onChange({ ...filters, ...(range ? rangeDates(range) : { from: '', to: '' }) });
  }

  return (
    <div className="filter-bar">
      <div className={hideSearch ? 'filter-bar-main is-compact no-search' : 'filter-bar-main is-compact'}>
        {!hideSearch && (
          <input
            type="search"
            className="filter-search"
            placeholder="Suche nach Titel, Ort, Beschreibung…"
            value={filters.search}
            onChange={(e) => set('search', e.target.value)}
          />
        )}
        <select value={filters.category} onChange={(e) => set('category', e.target.value)} aria-label="Kategorie">
          <option value="">Alle Kategorien</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <FilterToggle open={open} onToggle={() => setOpen((o) => !o)} activeCount={advancedCount} />
      </div>

      <TagBar counts={tagCounts} selected={selectedTags} onToggle={onToggleTag} />

      {open && (
        <div className="filter-bar-panel is-two-col">
          <fieldset className="filter-group">
            <legend>Zeitraum</legend>
            <Segmented
              label="Schnellauswahl"
              value={matchingRange(filters.from, filters.to) || (filters.from || filters.to ? 'custom' : '')}
              options={RANGE_LABELS}
              onChange={setRange}
            />
            <div className="filter-date-row">
              <label className="filter-field">
                <span className="filter-label">Von</span>
                <input type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} />
              </label>
              <label className="filter-field">
                <span className="filter-label">Bis</span>
                <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set('to', e.target.value)} />
              </label>
            </div>
          </fieldset>

          <fieldset className="filter-group">
            <legend>Format</legend>
            <Segmented
              label="Wo findet es statt?"
              value={filters.format}
              options={formatOptions}
              onChange={(v) => onChange({ ...filters, format: v, ort: v === 'onsite' || v === 'hybrid' ? filters.ort : '' })}
            />
            {(filters.format === 'onsite' || filters.format === 'hybrid') && (
              <label className="filter-field">
                <span className="filter-label">Ort</span>
                <input
                  type="search"
                  list="event-filter-orte"
                  placeholder="Stadt, z. B. Berlin"
                  value={filters.ort}
                  onChange={(e) => set('ort', e.target.value)}
                />
                <datalist id="event-filter-orte">
                  {CITIES.map((c) => (
                    <option key={c.name} value={c.name} />
                  ))}
                </datalist>
              </label>
            )}
          </fieldset>
        </div>
      )}

      <FilterSummary
        resultText={resultCount === null ? 'Lädt…' : `${resultCount} ${resultCount === 1 ? 'Event' : 'Events'}`}
        chips={chips}
        onRemove={remove}
        onReset={onReset}
      />
    </div>
  );
}
