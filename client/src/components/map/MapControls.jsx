// Schwebende Bedienung: Zoom, auf Ergebnisse zoomen, Ausschnitt DACH/Europa. Eine Gruppe, jeder Knopf mindestens 44 px.
export default function MapControls({ api, disabled }) {
  const call = (name, ...args) => () => api.current?.[name](...args);
  return (
    <div className="map-controls glass" role="group" aria-label="Kartenbedienung">
      <button type="button" disabled={disabled} onClick={call('zoomIn')} aria-label="Vergrößern" title="Vergrößern">
        +
      </button>
      <button type="button" disabled={disabled} onClick={call('zoomOut')} aria-label="Verkleinern" title="Verkleinern">
        −
      </button>
      <button type="button" disabled={disabled} onClick={call('fitResults')} aria-label="Auf alle Ergebnisse zoomen" title="Auf alle Ergebnisse zoomen">
        ⤢
      </button>
      <span className="map-controls-sep" aria-hidden="true" />
      <button type="button" disabled={disabled} onClick={call('showView', 'DACH')} title="Ausschnitt DACH">
        DACH
      </button>
      <button type="button" disabled={disabled} onClick={call('showView', 'Europa')} title="Ausschnitt Europa">
        Europa
      </button>
    </div>
  );
}
