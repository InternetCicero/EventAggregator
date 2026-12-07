import { useMemo, useState } from 'react';
import { AXES, AXIS_KEYS, axisRange } from '../../lib/check/questions';
import { applyPicks } from '../../lib/check/merge';
import { POLES } from '../../lib/check/types';

const FORMAT_TEXT = { onsite: 'vor Ort', online: 'online', hybrid: 'hybrid' };

function AxisBar({ axis, score, poleName }) {
  const { min, max } = axisRange(axis);
  const pct = Math.round(((score - min) / (max - min)) * 100);
  const high = POLES[axis][1];
  return (
    <li className="check-axis">
      <div className="check-axis-labels">
        <span>{AXES[axis].low}</span>
        <span>{AXES[axis].high}</span>
      </div>
      <div className="check-axis-track" role="img" aria-label={`${AXES[axis].low} bis ${AXES[axis].high}: du liegst bei ${poleName === high ? AXES[axis].high : AXES[axis].low}`}>
        <i style={{ left: `${Math.min(96, Math.max(4, pct))}%` }} />
      </div>
    </li>
  );
}

// Ergebnis mit Typ, Achsen, übernehmbaren Teilen und Wahl "Zusammenführen/Ersetzen"
export default function Result({ result, hasProfile, onApply, onRestart, saveError }) {
  const { type, scores, poles, balanced, proposal } = result;
  const items = useMemo(() => {
    const list = proposal.categories.map((c) => ({ key: `cat:${c}`, text: c }));
    for (const k of proposal.keywords) list.push({ key: `kw:${k}`, text: `Schlagwort „${k}“` });
    const formatText = proposal.formats.length ? proposal.formats.map((f) => FORMAT_TEXT[f]).join(', ') : 'Format egal';
    list.push({ key: 'format', text: formatText + (proposal.acceptOnline && proposal.formats.includes('onsite') ? ' (online okay)' : '') });
    list.push({ key: 'city', text: proposal.city ? `Stadt ${proposal.city}` : 'Stadt: überall', disabled: !proposal.city });
    list.push({ key: 'horizon', text: `nächste ${proposal.horizonDays} Tage` });
    return list;
  }, [proposal]);

  const [picked, setPicked] = useState(() => new Set(items.filter((i) => !i.disabled).map((i) => i.key)));
  const [mode, setMode] = useState('merge');

  function toggle(key) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function apply() {
    const adopted = applyPicks(proposal, {
      categories: proposal.categories.filter((c) => picked.has(`cat:${c}`)),
      keywords: proposal.keywords.filter((k) => picked.has(`kw:${k}`)),
      format: picked.has('format'),
      city: picked.has('city'),
      horizon: picked.has('horizon'),
    });
    onApply(adopted, mode, { type: type.id, axes: scores });
  }

  return (
    <section className="check-result" aria-labelledby="check-result-title">
      <p className="check-kicker">Dein Arbeitsstil bei Events</p>
      <h1 id="check-result-title" tabIndex={-1} ref={(el) => el?.focus()}>
        {type.name}
      </h1>
      <p className="check-tagline">{type.tagline}</p>
      <p>{type.text}</p>

      <ul className="check-axes" aria-label="So kommt dein Typ zustande">
        {AXIS_KEYS.map((axis, i) => (
          <AxisBar key={axis} axis={axis} score={scores[axis]} poleName={poles[i]} />
        ))}
      </ul>
      {AXIS_KEYS.some((a) => balanced[a]) && <p className="hint">Bei einer Achse war es ausgeglichen; sie ist zur naheliegenden Seite gerechnet.</p>}
      <p className="hint">Das ist eine Einordnung deiner Vorlieben für Events, kein Persönlichkeitstest.</p>

      <fieldset className="check-adopt">
        <legend>Das übernehmen wir in dein Profil</legend>
        <p className="hint">Nimm raus, was nicht passt.</p>
        <div className="check-chips">
          {items.map((i) => (
            <label key={i.key} className={picked.has(i.key) ? 'check-chip is-selected' : 'check-chip'}>
              <input type="checkbox" checked={picked.has(i.key)} disabled={i.disabled} onChange={() => toggle(i.key)} />
              <span>{i.text}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {hasProfile && (
        <fieldset className="check-mode">
          <legend>Du hast schon ein Profil</legend>
          <label>
            <input type="radio" name="mode" checked={mode === 'merge'} onChange={() => setMode('merge')} />
            Zusammenführen: ergänzen, deine Schlagwörter und Städte bleiben
          </label>
          <label>
            <input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
            Ersetzen: dein bisheriges Profil wird überschrieben
          </label>
        </fieldset>
      )}

      {saveError && <p className="error">Dein Browser erlaubt kein Speichern, daher lässt sich das Profil nicht übernehmen.</p>}

      <div className="check-nav">
        <button type="button" className="btn-ghost" onClick={onRestart}>
          Check wiederholen
        </button>
        <button type="button" onClick={apply}>
          Ins Profil übernehmen
        </button>
      </div>
    </section>
  );
}
