import { useState } from 'react';
import { Link } from 'react-router-dom';

export default function MapConsent({ onAccept }) {
  const [remember, setRemember] = useState(false);
  return (
    <div className="map-consent">
      <h3>Karte von OpenStreetMap</h3>
      <p>
        Beim Laden holt Ihr Browser die Kartenbilder direkt bei der OpenStreetMap Foundation (Vereinigtes Königreich).
        Sie erfährt dabei Ihre IP-Adresse, Browserangaben, die Adresse dieser Website und den betrachteten Ausschnitt.
        Mehr dazu in der <Link to="/datenschutz">Datenschutzerklärung</Link>.
      </p>
      <button type="button" onClick={() => onAccept(remember)}>
        Karte laden
      </button>
      <label className="checkbox-label">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Wahl merken
      </label>
      <p className="hint">Die Städteliste funktioniert auch ohne Karte.</p>
    </div>
  );
}
