import { useRef, useState } from 'react';
import IconButton from './IconButton';
import { TrashIcon } from './Icons';
import { LIMITS } from '../lib/matching/profile';
import { fold } from '../lib/matching/normalize';
import { goalProgress } from '../lib/profile/goalProgress';
import { linkStep } from '../lib/profile/linkedSteps';
import { ideasFor } from '../lib/profile/goalIdeas';
import { MAX_STEPS_AI_CHARS, STEPS_AI_ERRORS, buildStepsPrompt, parseStepsJson } from '../lib/profile/stepsAi';

// Eigene Schritte eines Ziels mit Stand (Spec 2026-12-14-ziele-level, Abschnitt 7): abhaken ist die Hauptaktion,
// Ändern und Ideen sind eingeklappt. Alles lebt im Entwurf des Profils und wird mit "Profil speichern" gesichert.
export default function GoalSteps({ goal, onChange, profile = null, linkableEvents = [] }) {
  const steps = Array.isArray(goal.steps) ? goal.steps : [];
  const [text, setText] = useState('');
  const [withProfile, setWithProfile] = useState(false); // Studienfach und Fähigkeiten nur auf Wunsch in den Prompt
  const [aiText, setAiText] = useState('');
  const [proposal, setProposal] = useState(null); // { items, selected: Set } nach "Antwort auswerten"
  const [aiInfo, setAiInfo] = useState(null);
  const [copied, setCopied] = useState(false);
  const promptRef = useRef(null);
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
  const prompt = buildStepsPrompt(goal, withProfile ? profile : null);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      promptRef.current?.select(); // ohne Zwischenablage: Text markieren, der Nutzer kopiert selbst
    }
  }
  function evaluate() {
    try {
      const items = parseStepsJson(aiText, steps);
      setProposal({ items, selected: new Set(items.map((_, i) => i)) });
      setAiInfo(null);
    } catch (err) {
      setProposal(null);
      setAiInfo(STEPS_AI_ERRORS[err?.code] ?? STEPS_AI_ERRORS['no-json']);
    }
  }
  function applyProposal() {
    // gegen den aktuellen Stand prüfen: zwischen Auswerten und Übernehmen kann sich die Liste geändert haben
    const have = new Set(steps.map((s) => fold(s.text)));
    const chosen = proposal.items
      .filter((item, i) => proposal.selected.has(i) && !have.has(fold(item.text)))
      .slice(0, LIMITS.goalSteps - steps.length);
    setSteps([...steps, ...chosen]);
    setProposal(null);
    setAiText('');
    setAiInfo(`${chosen.length} ${chosen.length === 1 ? 'Schritt' : 'Schritte'} übernommen.`);
  }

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
                {linkableEvents.length > 0 && (
                  <label className="goal-step-link">
                    <span className="hint">Event:</span>
                    <select value={s.eventId ?? ''} aria-label={`Event verknüpfen: ${s.text}`} onChange={(e) => setSteps(linkStep(goal, i, Number(e.target.value) || null).steps)}>
                      <option value="">keins</option>
                      {linkableEvents.map((ev) => (
                        <option key={ev.eventId} value={ev.eventId}>
                          {ev.title}
                        </option>
                      ))}
                      {s.eventId && !linkableEvents.some((ev) => ev.eventId === s.eventId) && <option value={s.eventId}>Event {s.eventId}</option>}
                    </select>
                  </label>
                )}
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

      <details className="goal-ai">
        <summary>Schritte mit deiner eigenen KI vorschlagen</summary>
        <p className="hint">Kopiere den Text, gib ihn in deine KI ein (z. B. ChatGPT oder Claude) und füge die Antwort hier ein. Der Text geht dabei an den Anbieter deiner KI, nicht an uns.</p>
        {profile && (
          <label className="checkbox-label">
            <input type="checkbox" checked={withProfile} onChange={(e) => { setWithProfile(e.target.checked); setCopied(false); }} />
            Mein Profil mitgeben: Studienrichtung und Skills (für persönlichere Vorschläge)
          </label>
        )}
        <textarea ref={promptRef} readOnly rows={6} value={prompt} aria-label="Prompt für deine KI" />
        <div className="profile-actions">
          <button type="button" className="btn-ghost" onClick={copyPrompt}>
            {copied ? 'Kopiert' : 'Prompt kopieren'}
          </button>
        </div>
        <label className="filter-field">
          <span className="filter-label">Antwort deiner KI einfügen</span>
          <textarea value={aiText} maxLength={MAX_STEPS_AI_CHARS} rows={4} onChange={(e) => setAiText(e.target.value)} />
        </label>
        <div className="profile-actions">
          <button type="button" disabled={!aiText.trim()} onClick={evaluate}>
            Antwort auswerten
          </button>
        </div>
        {aiInfo && (
          <p className="hint" role="status">
            {aiInfo}
          </p>
        )}
        {proposal && (
          <div className="cv-suggest">
            <p className="hint">Das hat deine KI vorgeschlagen. Hake ab, was nicht passt.</p>
            {proposal.items.map((item, i) => (
              <label key={i} className="checkbox-label">
                <input
                  type="checkbox"
                  checked={proposal.selected.has(i)}
                  onChange={() => {
                    const next = new Set(proposal.selected);
                    if (next.has(i)) next.delete(i);
                    else next.add(i);
                    setProposal({ ...proposal, selected: next });
                  }}
                />
                <span>{item.text}</span>
              </label>
            ))}
            <div className="profile-actions">
              <button type="button" disabled={proposal.selected.size === 0} onClick={applyProposal}>
                Übernehmen
              </button>
              <button type="button" className="btn-ghost" onClick={() => setProposal(null)}>
                Verwerfen
              </button>
            </div>
          </div>
        )}
      </details>

      {steps.length > 0 && (
        <details className="goal-edit">
          <summary>Schritte bearbeiten</summary>
          {steps.map((s, i) => (
            <div className="goal-edit-row" key={i}>
              <input
                aria-label={`Schritt ${i + 1}`}
                value={s.text}
                maxLength={LIMITS.stepText}
                onChange={(e) => edit(i, e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} // Enter soll nicht das ganze Profil absenden
              />
              <button type="button" className="btn-ghost" aria-label={`Schritt ${i + 1} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button type="button" className="btn-ghost" aria-label={`Schritt ${i + 1} nach unten`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}>
                ↓
              </button>
              <IconButton icon={TrashIcon} label={`Schritt ${i + 1} entfernen`} onClick={() => remove(i)} />
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
