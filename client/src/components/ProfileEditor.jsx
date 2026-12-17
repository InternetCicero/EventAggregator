import { useState } from 'react';
import { HORIZONS, cycleCategory, isActive } from '../lib/matching/profile';
import { summarizeInterests, summarizeWhere } from '../lib/profile/summary';
import ProfileCard from './ProfileCard';
import IconButton from './IconButton';
import { PlusIcon } from './Icons';

// Formular für das Profil: Interessen und Ort/Zeit, darunter weitere Abschnitte (children).
// Arbeitet auf einem Entwurf; gespeichert wird erst über onSave (in den Browser-Speicher).

const CATEGORY_STATE = {
  in: { className: 'category-chip is-in', mark: '✓', label: 'interessiert mich' },
  out: { className: 'category-chip is-out', mark: '✕', label: 'interessiert mich nicht' },
  none: { className: 'category-chip', mark: '', label: 'neutral' },
};

function KeywordInput({ keywords, suggestions, onChange }) {
  const [text, setText] = useState('');

  function add() {
    const value = text.trim();
    if (!value) return;
    onChange([...keywords, value]);
    setText('');
  }

  return (
    <div className="filter-field">
      <span className="filter-label">Schlagwörter, z. B. case, m&a</span>
      <div className="keyword-input">
        <input
          list="profile-keyword-suggestions"
          value={text}
          maxLength={40}
          placeholder="Schlagwort eingeben"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <IconButton icon={PlusIcon} label="Hinzufügen" onClick={add} disabled={!text.trim() || keywords.length >= 15} />
      </div>
      <datalist id="profile-keyword-suggestions">
        {suggestions.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      {keywords.length > 0 && (
        <div className="keyword-chips">
          {keywords.map((k) => (
            <button
              key={k}
              type="button"
              className="filter-chip"
              onClick={() => onChange(keywords.filter((x) => x !== k))}
            >
              {k}
              <span aria-label="Schlagwort entfernen"> ×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProfileEditor({ draft, onChange, categories, tags, formats, onSave, onCancel, onDelete, saving, canSave, open, setOpen, dirty, status, children }) {
  const saveable = canSave ?? isActive(draft);
  const set = (key, value) => onChange({ ...draft, [key]: value });
  const stateOf = (c) => (draft.categories.includes(c) ? 'in' : draft.excludedCategories.includes(c) ? 'out' : 'none');

  function toggleFormat(value) {
    set('formats', draft.formats.includes(value) ? draft.formats.filter((f) => f !== value) : [...draft.formats, value]);
  }

  return (
    <form
      className="profile-editor"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <ProfileCard
        id="pc-interests"
        title="Interessen"
        summary={summarizeInterests(draft)}
        open={open.interests === true}
        onToggle={() => setOpen('interests', !open.interests)}
      >
        <p className="hint">Tippen: interessiert, nochmal: nicht interessiert, nochmal: neutral.</p>
        <div className="category-chips">
          {categories.map((c) => {
            const state = CATEGORY_STATE[stateOf(c)];
            return (
              <button
                key={c}
                type="button"
                className={state.className}
                aria-label={`${c}: ${state.label}`}
                onClick={() => onChange(cycleCategory(draft, c))}
              >
                {state.mark && <span aria-hidden="true">{state.mark} </span>}
                {c}
              </button>
            );
          })}
        </div>
        <KeywordInput keywords={draft.keywords} suggestions={tags} onChange={(k) => set('keywords', k)} />
      </ProfileCard>

      <ProfileCard
        id="pc-where"
        title="Wo und wann"
        summary={summarizeWhere(draft)}
        open={open.where === true}
        onToggle={() => setOpen('where', !open.where)}
      >
        <div className="form-row">
          <label className="filter-field">
            <span className="filter-label">Hauptstadt</span>
            <input
              value={draft.cities.primary}
              maxLength={60}
              placeholder="z. B. München"
              onChange={(e) => set('cities', { ...draft.cities, primary: e.target.value })}
            />
          </label>
          <label className="filter-field">
            <span className="filter-label">Zweitstadt (optional)</span>
            <input
              value={draft.cities.secondary}
              maxLength={60}
              placeholder="z. B. Frankfurt"
              onChange={(e) => set('cities', { ...draft.cities, secondary: e.target.value })}
            />
          </label>
        </div>
        <label className="checkbox-label">
          <input type="checkbox" checked={draft.acceptOnline} onChange={(e) => set('acceptOnline', e.target.checked)} />
          Online-Events sind für mich okay
        </label>
        <div className="filter-field">
          <span className="filter-label">Bevorzugtes Format (leer = egal)</span>
          <div className="inline-fieldset">
            {formats.map((f) => (
              <label key={f.value} className="checkbox-label">
                <input type="checkbox" checked={draft.formats.includes(f.value)} onChange={() => toggleFormat(f.value)} />
                {f.label}
              </label>
            ))}
          </div>
        </div>
        <div className="filter-field">
          <span className="filter-label">Wie weit im Voraus?</span>
          <div className="segmented" role="group" aria-label="Zeitraum">
            {HORIZONS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={draft.horizonDays === d}
                className={draft.horizonDays === d ? 'seg is-active' : 'seg'}
                onClick={() => set('horizonDays', d)}
              >
                {d} Tage
              </button>
            ))}
          </div>
        </div>
      </ProfileCard>

      {children}

      {onDelete && (
        <p className="profile-footer">
          <button type="button" className="btn-danger profile-delete" onClick={onDelete}>
            Profil löschen
          </button>
        </p>
      )}

      <div className="profile-savebar">
        <p className={`profile-status ${status?.kind === 'ok' ? 'profile-message' : 'hint'}`} role="status">
          {status?.text ?? (dirty ? 'Ungespeicherte Änderungen' : !saveable ? (canSave === undefined ? 'Wähle eine Kategorie, ein Schlagwort oder eine Hauptstadt.' : 'Füll mindestens einen Bereich aus.') : '')}{' '}
          {status?.extra}
        </p>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Abbrechen
          </button>
        )}
        <button type="submit" disabled={!saveable || saving}>
          Profil speichern
        </button>
      </div>
    </form>
  );
}
