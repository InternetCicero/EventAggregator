import { useRef, useState } from 'react';
import EventCard from '../EventCard';
import { snapAfterDrag, stepSnap } from '../../lib/geo/drawer';

const REST = { online: 'online', unknown: 'ohne zuordenbaren Ort' };
const SNAP_LABEL = { peek: 'eingeklappt', half: 'halb geöffnet', full: 'voll geöffnet' };

// Seitenpanel (Desktop) bzw. Schublade mit drei Rastpunkten (Handy): Städteliste, Restgruppen, Events der Wahl.
export default function MapDrawer({ desktop, groups, selection, onCity, onRest, onBack, cardProps, snap, onSnap, heights, loading, onRevoke }) {
  const [drag, setDrag] = useState(null); // { startY, startHeight, height, t, v }
  const dragRef = useRef(null);
  const selectedCity = selection?.type === 'city' ? selection.name : null;

  const shown =
    selection?.type === 'city'
      ? { title: selection.name, list: groups.cities.find((c) => c.city === selection.name)?.events || [] }
      : selection
        ? { title: REST[selection.type], list: groups[selection.type] }
        : null;

  function down(e) {
    // Knöpfe im Kopf (z. B. "← Alle Städte") müssen klickbar bleiben; sie starten kein Wischen
    if (desktop || (e.currentTarget.className === 'drawer-head' && e.target.closest('button'))) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { startY: e.clientY, startHeight: heights[snap], last: e.clientY, lastT: e.timeStamp, v: 0 };
    setDrag({ height: heights[snap] });
  }
  function move(e) {
    const d = dragRef.current;
    if (!d) return;
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = (d.last - e.clientY) / dt;
    d.last = e.clientY;
    d.lastT = e.timeStamp;
    const h = Math.min(heights.full, Math.max(heights.peek, d.startHeight + (d.startY - e.clientY)));
    setDrag({ height: h });
  }
  function up(e) {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const moved = d.startY - e.clientY;
    setDrag(null);
    if (Math.abs(moved) < 6) return onSnap(stepSnap(snap, snap === 'full' ? -1 : 1)); // Tippen: weiter öffnen, am Ende schließen
    onSnap(snapAfterDrag(d.startHeight, moved, d.v, heights));
  }
  function key(e) {
    if (e.key === 'ArrowUp') onSnap(stepSnap(snap, 1));
    else if (e.key === 'ArrowDown') onSnap(stepSnap(snap, -1));
    else return;
    e.preventDefault();
  }

  const style = desktop ? undefined : { height: drag ? drag.height : heights[snap], transition: drag ? 'none' : undefined };

  return (
    <aside className={`map-drawer glass ${desktop ? 'is-panel' : 'is-sheet'} snap-${snap}`} style={style} aria-label="Städte und Events">
      {!desktop && (
        <button
          type="button"
          className="drawer-handle"
          aria-label={`Schublade ${SNAP_LABEL[snap]}, mit Pfeiltasten oder Wischen ändern`}
          aria-expanded={snap !== 'peek'}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={key}
        >
          <span className="drawer-grip" aria-hidden="true" />
        </button>
      )}
      <div className="drawer-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {shown ? (
          <>
            <button type="button" className="drawer-back" onClick={onBack}>
              ← Alle Städte
            </button>
            <h2 aria-live="polite">
              {shown.title} <small>{shown.list.length}</small>
            </h2>
          </>
        ) : (
          <h2>
            Städte <small>{loading ? '' : groups.cities.length}</small>
          </h2>
        )}
      </div>

      <div className="drawer-body">
        {shown ? (
          <div className="drawer-events">
            {shown.list.map((e) => (
              <EventCard key={e.id} event={e} {...cardProps} />
            ))}
          </div>
        ) : (
          <>
            <div className="map-rest">
              {Object.entries(REST).map(([key2, text]) => (
                <button key={key2} type="button" className="tag-toggle" disabled={groups[key2].length === 0} onClick={() => onRest(key2)}>
                  {groups[key2].length} {text}
                </button>
              ))}
            </div>
            <ul className="city-list" aria-label="Städte">
              {groups.cities.map((c) => (
                <li key={c.city}>
                  <button
                    type="button"
                    className={c.city === selectedCity ? 'city-button is-active' : 'city-button'}
                    aria-pressed={c.city === selectedCity}
                    onClick={() => onCity(c.city)}
                  >
                    <span>{c.city}</span>
                    <strong>{c.events.length}</strong>
                  </button>
                </li>
              ))}
              {groups.cities.length === 0 && <li className="hint">Keine Städte in dieser Auswahl.</li>}
            </ul>
          </>
        )}
        {onRevoke && (
          <button type="button" className="link-button drawer-revoke" onClick={onRevoke}>
            Karte wieder ausblenden
          </button>
        )}
      </div>
    </aside>
  );
}

