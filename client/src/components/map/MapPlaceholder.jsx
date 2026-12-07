import MapConsent from './MapConsent';

// Ruhige Fläche mit Einwilligungskarte, solange keine Karte geladen ist (es geht keine Anfrage nach außen)
export default function MapPlaceholder({ onAccept }) {
  return (
    <div className="map-placeholder">
      <MapConsent onAccept={onAccept} />
    </div>
  );
}
