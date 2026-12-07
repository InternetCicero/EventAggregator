// Rechenregeln für Karten-Schublade und Kartenrand (Spec 2026-12-07-karte-redesign).
// Rein und ohne React/Leaflet, damit sie sich ohne Browser testen lassen.

export const PEEK_HEIGHT = 96;
export const SNAPS = ['peek', 'half', 'full'];
export const SEARCH_ROOM = 76; // Platz für die Suchleiste oben
export const DRAWER_WIDTH = 368; // Seitenpanel am Desktop in px
export const DESKTOP_QUERY = '(min-width: 900px)';

// Sichtbare Höhe der Schublade je Rastpunkt (Handy)
export function snapHeights(containerHeight) {
  const full = Math.max(PEEK_HEIGHT + 40, containerHeight - SEARCH_ROOM);
  return { peek: PEEK_HEIGHT, half: Math.min(full - 20, Math.max(PEEK_HEIGHT + 20, Math.round(containerHeight * 0.5))), full };
}

export function nearestSnap(visibleHeight, heights) {
  return SNAPS.reduce((best, s) => (Math.abs(heights[s] - visibleHeight) < Math.abs(heights[best] - visibleHeight) ? s : best), 'peek');
}

// dir: +1 = weiter öffnen, -1 = weiter schließen; an den Enden bleibt es stehen
export function stepSnap(current, dir) {
  const i = SNAPS.indexOf(current) + dir;
  return SNAPS[Math.min(SNAPS.length - 1, Math.max(0, i))];
}

// Wischen: Zielrastpunkt aus Start, Verschiebung nach oben (positiv) und Geschwindigkeit
export function snapAfterDrag(startVisible, dragUp, velocityPxPerMs, heights) {
  const flick = Math.abs(velocityPxPerMs) > 0.6;
  const current = nearestSnap(startVisible, heights);
  if (flick) return stepSnap(current, velocityPxPerMs > 0 ? 1 : -1);
  return nearestSnap(startVisible + dragUp, heights);
}

// Rand der Karte, den Bedienelemente verdecken: für Ausschnitt und Flug (Leaflet-Padding)
export function insetsFor({ desktop, sheetHeight = PEEK_HEIGHT }) {
  if (desktop) return { top: SEARCH_ROOM, right: DRAWER_WIDTH + 28, bottom: 36, left: 24 };
  return { top: SEARCH_ROOM, right: 64, bottom: sheetHeight + 16, left: 16 };
}

// [[südlichster, westlichster], [nördlichster, östlichster]] der Koordinaten; null ohne Punkte
export function boundsOf(points) {
  if (points.length === 0) return null;
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  return [
    [Math.min(...lats), Math.min(...lons)],
    [Math.max(...lats), Math.max(...lons)],
  ];
}
