// Schwebender Knopf unten links: wechselt zwischen Liste und Karte.
export default function MapToggle({ isMap, onToggle }) {
  return (
    <button type="button" className="map-toggle" onClick={onToggle}>
      <span aria-hidden="true">{isMap ? '☰' : '⌖'}</span> {isMap ? 'Liste' : 'Karte'}
    </button>
  );
}
