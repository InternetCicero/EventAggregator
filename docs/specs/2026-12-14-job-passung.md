# Spec: Job-Passung (Vision Stufe H)

- **Status:** Approved (Plan vom 2026-12-14), umgesetzt
- **Baut auf:** `2026-11-07-fuer-dich` (Event-Matching), `2026-12-14-projekte-empfehlungen.md`

## 1. Nutzen

Stellen werden wie Events nach Passung zum eigenen Profil sortiert, mit kurzer Begründung („Warum: …“). Mit Konto zählt zusätzlich belegte Erfahrung (abgeschlossene Projekte, Empfehlungen) als kleiner Aufschlag.

## 2. Regeln

- Rechnung im Browser (`client/src/lib/matching/jobScorers.js`, gleiche Mechanik wie bei Events, Gewichte `JOB_WEIGHTS` in `weights.js`): Stellenart ↔ Zielart (30), Fähigkeiten/Studienfach/Ziel-Bereich/Erfahrung in Titel und Beschreibung (25), Schlagwörter (15), Ort (20), Arbeitsmodell (10), Abschluss (15), Sprache ab B2 (10). Leere Profilfelder entfallen, sie bestrafen nicht.
- Ausgeschlossen: Frist abgelaufen. Ohne aktives Profil bleibt die Reihenfolge wie bisher.
- **Erfahrungssignal** (`GET /api/me/signals`, nur mit Konto, nur eigene Daten): Level, Kategorien und Fähigkeiten abgeschlossener (zu zweit bestätigter) Projekte, Anzahl freigegebener Empfehlungen. Es wird nur ein Aufschlag von höchstens 10 Punkten gerechnet, der Treffer im Stellentext voraussetzt; wer nichts vorweisen kann, verliert nichts (Scorer ohne Maximum). Begründung z. B. „2 abgeschlossene Projekte in diesem Bereich“.
- Das Profil verlässt den Browser nicht; es gibt keine Anfrage mit Profildaten. Auf dem öffentlichen Profil steht das Erfahrungssignal als Zusammenfassung (Level, Projekte, Empfehlungen).
- Ansichten: Entdecken (Feed), Jobs & Praktika mit Schalter „Nur passende Stellen zeigen“.

## 3. Bedrohungen

Erfahrung lässt sich nur über bestätigte Projekte (Stufe G) aufbauen, ist gedeckelt und beeinflusst nur die eigene Sortierung. Kein Ranking von Personen für Arbeitgeber, keine Weitergabe an Dritte.

## 4. Akzeptanz

`client/test/job-scorers.test.js` (Zielart, Abschluss/Sprache/Ort, Titel vs. Beschreibung, Frist, Deckelung, 500 Stellen unter 150 ms), `server/test/projects.test.js` (Signale), `e2e/tests/jobs-passung.spec.js`.
