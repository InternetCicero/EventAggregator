import { useEffect, useRef } from 'react';
import { CITIES } from '../../lib/geo/cities';
import { QUICK_CITIES } from '../../lib/check/questions';

const CITY_OPTIONS = [...CITIES].map((c) => c.name).sort((a, b) => a.localeCompare(b, 'de'));

// Eine Frage pro Bildschirm. Einzelauswahl springt bei Klick oder Tipp weiter, per Tastatur nicht
// (dort bestätigt "Weiter"), damit niemand ungewollt weiterrutscht.
export default function QuestionStep({ question, value, onChange, onNext, onBack, index, total, canGoBack }) {
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, [question.id]);

  // bei der Mehrfachauswahl darf man auch nichts wählen ("du kannst auch keine wählen")
  const answered = question.type === 'multi' ? true : question.type === 'city' ? typeof value === 'string' : Boolean(value);
  const single = question.type === 'single' || question.type === 'city';

  function pointerAdvance(e) {
    if (single && e.detail > 0) setTimeout(onNext, 220);
  }

  const radio = (id, label, hint, checked, onPick) => (
    <label key={id} className={checked ? 'check-option is-selected' : 'check-option'}>
      <input type="radio" name={question.id} checked={checked} onChange={onPick} onClick={pointerAdvance} />
      <span className="check-option-label">{label}</span>
      {hint && <small>{hint}</small>}
    </label>
  );

  return (
    <section className="check-step" aria-labelledby="check-question">
      <div className="check-progress">
        <span id="check-progress-text">Frage {index + 1} von {total}</span>
        <div className="check-bar" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={index + 1} aria-labelledby="check-progress-text">
          <i style={{ width: `${((index + 1) / total) * 100}%` }} />
        </div>
      </div>

      <fieldset className="check-fieldset">
        <legend ref={heading} id="check-question" tabIndex={-1}>
          {question.title}
        </legend>
        {question.hint && <p className="hint">{question.hint}</p>}

        {question.type === 'single' && (
          <div className="check-options">
            {question.options.map((o) => radio(o.id, o.label, o.hint, value === o.id, () => onChange(o.id)))}
          </div>
        )}

        {question.type === 'multi' && (
          <div className="check-options">
            {question.options.map((o) => {
              const checked = Array.isArray(value) && value.includes(o.id);
              return (
                <label key={o.id} className={checked ? 'check-option is-selected' : 'check-option'}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onChange(checked ? value.filter((v) => v !== o.id) : [...(Array.isArray(value) ? value : []), o.id])}
                  />
                  <span className="check-option-label">{o.label}</span>
                </label>
              );
            })}
          </div>
        )}

        {question.type === 'city' && (
          <>
            <div className="check-options is-compact">
              {radio('anywhere', 'Überall', null, value === '', () => onChange(''))}
              {QUICK_CITIES.map((c) => radio(c, c, null, value === c, () => onChange(c)))}
            </div>
            <label className="check-city-select">
              <span>Andere Stadt</span>
              <select
                value={value && !QUICK_CITIES.includes(value) ? value : ''}
                onChange={(e) => e.target.value && onChange(e.target.value)}
              >
                <option value="">Stadt wählen …</option>
                {CITY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </fieldset>

      <div className="check-nav">
        <button type="button" className="btn-ghost" onClick={onBack} disabled={!canGoBack}>
          Zurück
        </button>
        <button type="button" onClick={onNext} disabled={!answered}>
          {index + 1 === total ? 'Ergebnis ansehen' : 'Weiter'}
        </button>
      </div>
    </section>
  );
}
