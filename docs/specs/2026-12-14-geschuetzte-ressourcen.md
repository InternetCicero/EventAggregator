# Spec: Geschützte Ressourcen (Vision Stufe I)

- **Status:** Approved (Plan vom 2026-12-14), umgesetzt (Schema v15)
- **Baut auf:** `2026-12-14-teilnahme-xp.md` (XP-Ledger)

## 1. Nutzen

Redaktionelle Inhalte (Checklisten, Vorlagen, Links) werden mit gesammelten Punkten freigeschaltet. Das gibt XP einen konkreten Gegenwert, ohne Zahlungen.

## 2. Regeln

- Katalog `server/protected/resources.json` (nur Betreiber, im Repository): `id`, `title`, `description`, `cost`, `type` (`datei` mit `file` im selben Ordner oder `link` mit `https`-URL). Der Katalog wird beim Start streng geprüft, ungültige Einträge entfallen.
- **Punkte = verdiente XP − ausgegebene Kosten** (`unlocks`). Das **Level** hängt an den verdienten XP und sinkt nie.
- `GET /api/me/resources`: Guthaben und Liste (Kosten, ob freigeschaltet), nie der Inhalt.
- `POST /api/me/resources/:id/unlock`: in einer Transaktion Guthaben prüfen, buchen, einmalig. Zu wenig Punkte: 402, schon freigeschaltet: 409.
- `GET /api/me/resources/:id/content`: nur bei Freischaltung (sonst 404). Datei als Download (`nosniff`, `no-store`), Link als JSON.
- Der Ordner `protected/` liegt außerhalb des ausgelieferten Clients und wird nie statisch bereitgestellt. Pfade kommen ausschließlich aus dem geprüften Katalog (Dateiname ohne Pfadzeichen, Auflösung innerhalb des Ordners).
- Löschen des Kontos entfernt Freischaltungen (Cascade), der Export enthält sie. Admin sieht nur Zahlen je Ressource.
- Nicht Teil: Zahlung. `source` ist auf `points` beschränkt und kann später um `payment` erweitert werden.

## 3. Bedrohungen

Path-Traversal (Katalog-Whitelist, Test), Umgehen der Sperre (Inhalt nur über die gesicherte Route, Test auf statische Pfade), Doppelbuchung und negatives Guthaben (Transaktion, Primärschlüssel, Test mit parallelen Anfragen), Weitergabe (Ressourcen sind redaktionell und nicht personalisiert; kein Schutz gegen Kopieren, bewusst nicht Ziel).

## 4. Akzeptanz

`server/test/resources.test.js` (7 Tests), `e2e/tests/ressourcen.spec.js`.

## Ein Katalog in der Oberfläche (Materialien)

Frei nutzbare Materialien (`client/src/data/materials.json`) und Ressourcen mit Preis (`server/protected/resources.json`) erscheinen gemeinsam unter „Entdecken → Materialien“, mit denselben Karten und Filtern (Thema, Format, Zugang). Frei bekommt das Abzeichen „Frei“, Ressourcen zeigen Preis und Guthaben. Das optionale Feld `category` in `resources.json` ordnet eine Ressource einem Thema zu. Ein Material kostenpflichtig machen heißt: Inhalt nach `server/protected/` verschieben und in `resources.json` mit `cost` eintragen. Nur dort ist er serverseitig geschützt, denn `materials.json` wird mit dem Client ausgeliefert.

## Preisleitlinie

Grundlage ist die Verdienstrate: eine Teilnahme bringt 10 bis 15 XP (25 mit Bestätigung), ein abgeschlossenes Projekt etwa 35 bis 55, ein Kontakt 5. Wer aktiv ist, kommt auf etwa 50 bis 100 XP pro Woche.

- **Externe Angebote (Links zu fremden Diensten):** kostenlos, wir stellen dort keinen eigenen Inhalt bereit. **Eigene Vorlagen als Link** (z. B. Canva-Vorlage) sind dagegen Ressourcen mit Preis.
- **Skills (ZIP):** 30 bis 50 Punkte, also ein bis drei Teilnahmen. Kompakte Skills 30, umfangreichere 40, der Bewerbungs-Skill 50.
- **Vorlagen und Checklisten:** ab 60 Punkte, grob ein Projekt oder vier Teilnahmen. Aktuell die CV-Vorlage (Canva-Link) mit 60.

Das Preisniveau lässt sich in `server/protected/resources.json` je Eintrag ändern, ohne Code anzufassen.
