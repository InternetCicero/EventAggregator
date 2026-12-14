import { Link } from 'react-router-dom';
import { goalStands } from '../lib/profile/goalStand';
import { useSavedItems } from '../lib/useSaved';

// Stand je Ziel (Spec 2026-12-14-ziele-level, Abschnitt 6): vier Segmente, Stufenname, genau ein nächster Schritt,
// die Bausteine eingeklappt. Wird bei jedem Rendern aus Entwurf und Merkliste berechnet, nichts wird gespeichert.
function goToCard(id, setOpen) {
  setOpen(id, true);
  setTimeout(() => {
    const body = document.getElementById(`pc-${id}-body`);
    const card = body?.closest('section');
    card?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    card?.querySelector('input, select, button.pcard-add')?.focus?.({ preventScroll: true });
  }, 0);
}

export default function GoalStands({ draft, setOpen }) {
  const saved = useSavedItems();
  const stands = goalStands(draft, saved);
  if (!stands.length) return null;
  return (
    <ul className="goal-stands">
      {stands.map((s, i) => (
        <li className="goal-stand" key={i}>
          <div className="goal-stand-head">
            <span className="goal-stand-title">
              {s.goal.kind}
              {s.goal.field ? ` · ${s.goal.field}` : ''}
            </span>
            <span className="goal-stand-name">{s.stageName}</span>
          </div>
          <div className="goal-stand-bar" role="img" aria-label={`Stufe ${s.stage} von ${s.segments}: ${s.stageName}`}>
            {Array.from({ length: s.segments }, (_, k) => (
              <span key={k} className={k < s.stage ? 'is-on' : ''} />
            ))}
          </div>
          <p className="goal-stand-next">
            {s.next ? (
              s.next.to === 'events' ? (
                <Link to="/fuer-dich">Nächster Schritt: {s.next.label} ›</Link>
              ) : (
                <button type="button" className="goal-stand-link" onClick={() => goToCard(s.next.to, setOpen)}>
                  Nächster Schritt: {s.next.label} ›
                </button>
              )
            ) : (
              <Link to="/fuer-dich">Alles da. Schau dir passende Events an ›</Link>
            )}
          </p>
          <details className="goal-stand-blocks">
            <summary>
              Bausteine ({s.done} von {s.total})
            </summary>
            <ul>
              {s.blocks.map((b) => (
                <li key={b.id} className={b.met ? 'is-met' : ''}>
                  <span aria-hidden="true">{b.met ? '✓' : '○'}</span> {b.label}
                  <span className="visually-hidden">{b.met ? ' (erfüllt)' : ' (offen)'}</span>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  );
}
