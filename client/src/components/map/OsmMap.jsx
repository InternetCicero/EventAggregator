// Wird erst nach der Einwilligung geladen (siehe MapShell); nur hier kommen Leaflet und die Cluster vor.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { cityByName } from '../../lib/geo/cities';
import { boundsOf } from '../../lib/geo/drawer';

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
const CITY_ZOOM = 11; // Zoomstufe auf Stadtebene
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function pinIcon(count, { active = false, cluster = false } = {}) {
  const size = Math.round(Math.min(60, 40 + Math.sqrt(count) * 3));
  const cls = ['map-pin', active && 'is-active', cluster && 'is-cluster'].filter(Boolean).join(' ');
  return L.divIcon({ className: 'map-pin-wrap', html: `<span class="${cls}">${count}</span>`, iconSize: [size, 34], iconAnchor: [size / 2, 17] });
}

const OsmMap = forwardRef(function OsmMap({ cities, selected, onSelect, insets }, ref) {
  const node = useRef(null);
  const map = useRef(null);
  const cluster = useRef(null);
  const pins = useRef(new Map());
  const insetsRef = useRef(insets);
  const userMoved = useRef(false);
  const programmatic = useRef(false);
  const timer = useRef(null);
  const pendingZoom = useRef(0);
  const zooming = useRef(false);
  const [failed, setFailed] = useState(false);
  insetsRef.current = insets;

  // Programmatische Bewegung merken, damit sie nicht als "Nutzer hat die Karte bewegt" zählt
  function run(action) {
    programmatic.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => (programmatic.current = false), 1800);
    action();
  }

  function pad() {
    const i = insetsRef.current;
    return { paddingTopLeft: [i.left, i.top], paddingBottomRight: [i.right, i.bottom] };
  }

  function fitBounds(bounds, maxZoom = 18) {
    run(() => map.current.fitBounds(bounds, { ...pad(), maxZoom, animate: !reducedMotion() }));
  }

  // Schnelle Klicks auf +/- sammeln sich zu einer Zoomanimation (Leaflet würde Klicks während der Animation verwerfen)
  function applyPendingZoom() {
    const m = map.current;
    if (!m || zooming.current || pendingZoom.current === 0) return;
    const target = Math.min(m.getMaxZoom(), Math.max(m.getMinZoom(), m.getZoom() + pendingZoom.current));
    pendingZoom.current = 0;
    if (target === m.getZoom()) return;
    zooming.current = true;
    m.setZoom(target);
  }
  function zoomBy(delta) {
    pendingZoom.current += delta;
    applyPendingZoom();
  }

  const api = {
    zoomIn: () => zoomBy(1),
    zoomOut: () => zoomBy(-1),
    showView(name) {
      userMoved.current = true;
      fitBounds(VIEWS[name]);
    },
    // Auf alle Ergebnisse zoomen; ab hier folgt die Karte wieder den Filtern
    fitResults(list = cities) {
      userMoved.current = false;
      const b = boundsOf(list.map((c) => cityByName.get(c.city)));
      fitBounds(b || VIEWS.DACH, 11);
    },
    // Sanft zur Stadt, so verschoben, dass sie nicht unter Panels liegt
    flyToCity(name) {
      const c = cityByName.get(name);
      const m = map.current;
      if (!c || !m) return;
      userMoved.current = true;
      const zoom = Math.max(m.getZoom(), CITY_ZOOM);
      const i = insetsRef.current;
      const target = m.unproject(m.project([c.lat, c.lon], zoom).add([(i.right - i.left) / 2, (i.bottom - i.top) / 2]), zoom);
      run(() => (reducedMotion() ? m.setView(target, zoom, { animate: false }) : m.flyTo(target, zoom, { duration: 0.9 })));
    },
  };
  useImperativeHandle(ref, () => api);

  useEffect(() => {
    const m = L.map(node.current, {
      zoomControl: false,
      attributionControl: false, // Quellenangabe steht dauerhaft sichtbar in der Oberfläche (MapShell)
      zoomSnap: 0.5,
      wheelPxPerZoomLevel: 90,
      wheelDebounceTime: 25,
      worldCopyJump: true,
    });
    m.fitBounds(VIEWS.DACH, pad());
    let loaded = 0;
    const tiles = L.tileLayer(TILES, {
      maxZoom: 18,
      // nur die Domain als Referrer, nie Pfad oder Filter (OpenStreetMap verlangt einen Referrer)
      referrerPolicy: 'origin',
    });
    tiles.on('tileload', () => {
      loaded += 1;
      setFailed(false);
    });
    tiles.on('tileerror', () => loaded === 0 && setFailed(true));
    tiles.addTo(m);
    cluster.current = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 46,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: (c) => pinIcon(c.getAllChildMarkers().reduce((sum, mk) => sum + mk.options.count, 0), { cluster: true }),
    }).addTo(m);
    m.on('movestart zoomstart', () => {
      if (!programmatic.current) userMoved.current = true;
    });
    m.on('moveend', () => {
      programmatic.current = false;
    });
    // Zoomstufe als Attribut: erleichtert Tests und Fehlersuche
    const publishZoom = () => node.current && (node.current.dataset.zoom = String(m.getZoom()));
    m.on('zoomend moveend', publishZoom);
    m.on('zoomend', () => {
      zooming.current = false;
      applyPendingZoom();
    });
    publishZoom();
    map.current = m;
    return () => {
      clearTimeout(timer.current);
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Punkte neu setzen, wenn sich die Städte ändern; Ausschnitt folgt den Filtern, solange man nicht selbst bewegt hat
  const key = cities.map((c) => `${c.city}:${c.events.length}`).join('|');
  const firstKey = useRef(key);
  useEffect(() => {
    const layer = cluster.current;
    layer.clearLayers();
    pins.current = new Map();
    const markers = cities.map(({ city, events }) => {
      const { lat, lon } = cityByName.get(city);
      const label = `${city}: ${events.length} ${events.length === 1 ? 'Event' : 'Events'}`;
      const marker = L.marker([lat, lon], { icon: pinIcon(events.length), count: events.length, title: label, alt: label, riseOnHover: true });
      marker.on('click', () => onSelect(city));
      pins.current.set(city, marker);
      return marker;
    });
    layer.addLayers(markers);
    if (key !== firstKey.current && !userMoved.current && cities.length) api.fitResults();
    firstKey.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // gewählte Stadt hervorheben
  useEffect(() => {
    for (const [city, marker] of pins.current) marker.setIcon(pinIcon(marker.options.count, { active: city === selected }));
  }, [selected, key]);

  return (
    <div className="map-canvas-wrap">
      <div ref={node} className="map-canvas" role="application" aria-label="Karte der Events, mit Pfeiltasten verschiebbar, mit Plus und Minus zoombar" />
      {failed && <p className="map-error">Die Kartenbilder lassen sich gerade nicht laden. Die Städteliste funktioniert weiterhin.</p>}
    </div>
  );
});

export default OsmMap;
