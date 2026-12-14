import { useState } from 'react';
import { LIMITS } from '../lib/matching/profile';
import { fold } from '../lib/matching/normalize';
import { goalProgress } from '../lib/profile/goalProgress';
import { ideasFor } from '../lib/profile/goalIdeas';

// Eigene Schritte eines Ziels mit Stand (Spec 2026-12-14-ziele-level, Abschnitt 7): abhaken ist die Hauptaktion,
// Ändern und Ideen sind eingeklappt. Alles lebt im Entwurf des Profils und wird mit "Profil speichern" gesichert.
export default function GoalSteps({ goal, onChange }) {
  const steps = Array.isArray(goal.steps) ? goal.steps : [];
  const [text, setText] = useState('');
  const p = goalProgress(goal);
  const full = steps.length >= LIMITS.goalSteps;
  const setSteps = (next) => onChange({ steps: next });
  const toggle = (i) => setSteps(steps.map((s, j) => (j === i ? { ...s, done: !s.done } : s)));
  const edit = (i, value) => setSteps(steps.map((s, j) => (j === i ? { ...s, text: value } : s)));
  const remove = (i) => setSteps(steps.filter((_, j) => j !== i));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[i], next[j]] = [next[j], next[i]];
    setSteps(next);
  };
  const exists = (t) => steps.some((s) => fold(s.text) === fold(t));
  const add = (t) => {
    const clean = t.replace(/\s+/g, ' ').trim().slice(0, LIMITS.stepText);
    if (!clean || full || exists(clean)) return false;
    setSteps([...steps, { text: clean, done: false }]);
    return true;
  };
  const ideas = ideasFor(goal.kind).filter((t) => !exists(t));

  return (
    <div className="goal-steps">
      {p.stage ? (
        <>
          <div className="goal-stand-head">
            <span className="goal-stand-name">{p.stageName}</span>
            <span className="hint">
              {p.done} von {p.total} Schritten erledigt
            </span>
          </div>
          <div className="goal-stand-bar" role="img" aria-label={`Stufe ${p.stage} von ${p.segments}: ${p.stageName}, ${p.done} von ${p.total} Schritten erledigt`}>
            {Array.from({ length: p.segments }, (_, k) => (
              <span key={k} className={k < p.stage ? 'is-on' : ''} />
            ))}
          </div>
          <ul className="goal-step-list">
            {steps.map((s, i) => (
              <li key={i} className={`${s.done ? 'is-done' : ''} ${p.next?.index === i ? 'is-next' : ''}`}>
                <label className="goal-step-check">
                  <input type="checkbox" checked={s.done === true} onChange={() => toggle(i)} />
                  <span>{s.text}</span>
                  {p.next?.index === i && <span className="goal-step-tag">nächster Schritt</span>}
                </label>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="hint">Noch keine Schritte. Such dir unten Ideen aus oder schreib einen eigenen.</p>
      )}

      {ideas.length > 0 && !full && (
        <details className="goal-ideas" open={steps.length === 0}>
          <summary>Ideen</summary>
          <ul>
            {ideas.map((t) => (
              <li key={t}>
                <button type="button" className="btn-ghost" onClick={() => add(t)}>
                  + {t}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="goal-step-add">
        <label className="filter-field">
          <span className="filter-label">Eigener Schritt</span>
          <input
            value={text}
            maxLength={LIMITS.stepText}
            placeholder="z. B. 3 Fallstudien üben"
            disabled={full}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault(); // Enter soll den Schritt anlegen, nicht das ganze Profil absenden
              if (add(text)) setText('');
            }}
          />
        </label>
        <button
          type="button"
          className="btn-ghost"
          disabled={full || !text.trim()}
          onClick={() => {
            if (add(text)) setText('');
          }}
        >
          + Schritt hinzufügen
        </button>
      </div>
      {full && <p className="hint">Höchstens {LIMITS.goalSteps} Schritte.</p>}

      {steps.length > 0 && (
        <details className="goal-edit">
          <summary>Schritte bearbeiten</summary>
          {steps.map((s, i) => (
            <div className="goal-edit-row" key={i}>
              <input aria-label={`Schritt ${i + 1}`} value={s.text} maxLength={LIMITS.stepText} onChange={(e) => edit(i, e.target.value)} />
              <button type="button" className="btn-ghost" aria-label={`Schritt ${i + 1} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button type="button" className="btn-ghost" aria-label={`Schritt ${i + 1} nach unten`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}>
                ↓
              </button>
              <button type="button" className="btn-ghost" aria-label={`Schritt ${i + 1} entfernen`} onClick={() => remove(i)}>
                Entfernen
              </button>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
