// Wird erst nach der Einwilligung geladen (React.lazy-artig in MapView); nur hier kommt Leaflet vor.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cityByName } from '../../lib/geo/cities';

const VIEWS = {
  DACH: [
    [45.8, 5.8],
    [55.1, 17.2],
  ],
  Europa: [
    [36, -11],
    [62, 30],
  ],
};
// Zoomstufe, auf die ein Klick auf eine Stadt hineinzoomt (Stadtebene)
const CITY_ZOOM = 11;
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende · ' +
  '<a href="https://www.openstreetmap.org/fixthemap">Kartenfehler melden</a>';

function markerIcon(count, active) {
  const size = Math.round(Math.min(52, 32 + Math.sqrt(count) * 4));
  return L.divIcon({
    className: active ? 'map-marker is-active' : 'map-marker',
    html: `<span>${count}</span>`,
    iconSize: [size, size],
  });
}

export default function OsmMap({ cities, selected, onSelect }) {
  const node = useRef(null);
  const map = useRef(null);
  const markers = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const m = L.map(node.current, { scrollWheelZoom: false });
    m.fitBounds(VIEWS.DACH);
    let loaded = 0;
    const tiles = L.tileLayer(TILES, {
      maxZoom: 18,
      attribution: ATTRIBUTION,
      // nur die Domain als Referrer, nie Pfad oder Filter (OpenStreetMap verlangt einen Referrer)
      referrerPolicy: 'origin',
    });
    tiles.on('tileload', () => {
      loaded += 1;
      setFailed(false);
    });
    tiles.on('tileerror', () => loaded === 0 && setFailed(true));
    tiles.addTo(m);
    markers.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = markers.current;
    layer.clearLayers();
    for (const { city, events } of cities) {
      const { lat, lon } = cityByName.get(city);
      const label = `${city}: ${events.length} ${events.length === 1 ? 'Event' : 'Events'}`;
      // Klick auf die Zahl wählt die Stadt und zoomt hinein (nie weiter heraus, als der Nutzer schon ist)
      const open = () => {
        onSelect(city);
        map.current.setView([lat, lon], Math.max(map.current.getZoom(), CITY_ZOOM), { animate: true });
      };
      L.marker([lat, lon], { icon: markerIcon(events.length, city === selected), title: label, alt: label, riseOnHover: true })
        .on('click', open)
        .on('keypress', (e) => e.originalEvent.key === 'Enter' && open())
        .addTo(layer);
    }
  }, [cities, selected, onSelect]);

  return (
    <div className="map-frame">
      <div className="map-views">
        {Object.keys(VIEWS).map((name) => (
          <button key={name} type="button" className="btn-ghost" onClick={() => map.current?.fitBounds(VIEWS[name])}>
            {name}
          </button>
        ))}
      </div>
      {failed && (
        <p className="error">Die Kartenbilder lassen sich gerade nicht laden. Die Städteliste funktioniert weiterhin.</p>
      )}
      <div ref={node} className="map-canvas" />
    </div>
  );
}
