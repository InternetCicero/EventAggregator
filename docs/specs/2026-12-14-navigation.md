# Spec: Navigation Entdecken / Ich / Netzwerk (Vision Stufe D)

- **Status:** Approved (Plan vom 2026-12-14), umgesetzt
- **Baut auf:** `docs/vision.md` Abschnitt 5

## Entscheidung

Die Kopfzeile zeigt nur noch **Entdecken** und **Ich** (Admin steht im Footer). **Netzwerk** erscheint mit seinen Reitern in Stufe E, sobald es dort etwas gibt (keine leeren Platzhalter).

| Bereich | Reiter |
|---|---|
| Entdecken | Für dich (`/fuer-dich`), Events (`/`), Jobs & Praktika, Materialien, Event hinzufügen, Stelle einreichen |
| Ich | Profil, Merkliste (Zähler am Menüpunkt), mit Konto Zusagen, Statistik, Konto; ohne Konto, wenn Konten an sind, Anmelden |

- „Für dich“ (`/fuer-dich`) ist der eine Feed für Events und Jobs; der frühere Reiter „Feed“ ist darin aufgegangen und `/entdecken` leitet dorthin um. Oben stehen Profilkopf, Ziel und Check-Einstieg, darunter die Chips „Alle / Events / Jobs“. Mit aktivem Profil sind Events in „Passt sehr gut“ und „Könnte dich interessieren“ gruppiert, Jobs nach Passung sortiert; ohne Profil gilt die zeitliche Sortierung. In „Alle“ je Art die ersten 6. Das Profil bleibt im Browser.
- Alle bisherigen Adressen bleiben gültig. Die Zuordnung zu einem Bereich steht in `client/src/lib/sections.js` (`sectionOf`).

## Akzeptanz

Getestet in `e2e/tests/fuer-dich.spec.js` (Menüpunkte, aktiver Bereich und Reiter je Adresse), `layout.spec.js` (Für dich mit Chips, Überlauf), `merkliste.spec.js` (Zähler).

## Änderung 2026-12-15
„Feed“ und „Für dich“ zeigten dieselben Events mit demselben Ranking und sind zu einem Reiter „Für dich“ zusammengelegt (Seite `ForYou.jsx`, `Entdecken.jsx` entfällt).
