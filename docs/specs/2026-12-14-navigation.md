# Spec: Navigation Entdecken / Ich / Netzwerk (Vision Stufe D)

- **Status:** Approved (Plan vom 2026-12-14), umgesetzt
- **Baut auf:** `docs/vision.md` Abschnitt 5

## Entscheidung

Die Kopfzeile zeigt nur noch **Entdecken** und **Ich** (Admin steht im Footer). **Netzwerk** erscheint mit seinen Reitern in Stufe E, sobald es dort etwas gibt (keine leeren Platzhalter).

| Bereich | Reiter |
|---|---|
| Entdecken | Feed (`/entdecken`), Events (`/`), Jobs & Praktika, Für dich, Materialien, Event hinzufügen, Stelle einreichen |
| Ich | Profil, Merkliste (Zähler am Menüpunkt), mit Konto Zusagen, Statistik, Konto; ohne Konto, wenn Konten an sind, Anmelden |

- `/entdecken` zeigt Events (nach Passung sortiert, wenn ein Profil aktiv ist) und Jobs; Chips „Alle / Events / Jobs“. Das Profil bleibt im Browser. Job-Passung kommt mit Stufe H.
- Alle bisherigen Adressen bleiben gültig. Die Zuordnung zu einem Bereich steht in `client/src/lib/sections.js` (`sectionOf`).

## Akzeptanz

Getestet in `e2e/tests/fuer-dich.spec.js` (Menüpunkte, aktiver Bereich und Reiter je Adresse), `layout.spec.js` (Feed, Überlauf), `merkliste.spec.js` (Zähler).
