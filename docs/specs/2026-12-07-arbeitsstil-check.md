# Spec: Arbeitsstil-Check, Merkliste und Kalender-Export (ohne Konten)

- **Status:** In Review (alle Teile umgesetzt)
- **Version:** 1
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-07
- **Approved:** 2026-12-07
- **Baut auf:** `2026-11-07-fuer-dich.md` (Profil und Empfehlungen im Browser, live)

## 1. Ziel

Besucher sollen ohne Konto in etwa zwei Minuten **ein Profil bekommen**, das ihnen passende Events zeigt, sich **Events merken** und sie **mit einem Klick in den Kalender legen** können.

Leitplanken (wie bei "Für dich"):

- **Alles bleibt im Browser.** Profil und Merkliste liegen nur im `localStorage`, gerechnet wird im Browser, an den Server geht nichts davon.
- **Keine Konten, keine KI, kein Tracking der Antworten.**
- **Das Profil bleibt die einzige Schnittstelle.** Der Check befüllt nur das bestehende Profil; die Empfehlungsrechnung bleibt unverändert.
- **Kein Psychotest.** Der Check erfasst **Vorlieben für Events und Arbeitsumfeld**, stellt keine Diagnose und behauptet keine Wissenschaftlichkeit.

## 2. Scope

### Teil A: Arbeitsstil-Check

- Neue Seite **`/fuer-dich/check`**, erreichbar über "Check starten" auf der Seite "Für dich" (besonders hervorgehoben, solange noch kein Profil existiert)
- **9 kurze Fragen**, jeweils eine pro Bildschirm, große Antwortkarten zum Antippen, Fortschritt "Frage 3 von 9", **Zurück** möglich, Antworten per Tastatur wählbar, kein Zeitdruck
- Fragen decken ab: Gruppengröße und Austausch, Lernen mit Mitmachen oder Zuhören, Tempo, Rahmen (Konzern oder Gründerszene), Branchen (mehrfach), Ziel der nächsten Monate, Format (online, vor Ort, beides), Stadt, Planungshorizont
- **Ergebnis-Seite:**
  - Ein **Typ** aus 8 Arbeitsstil-Typen mit Namen und 2 bis 3 Sätzen dazu (Entwurf in Abschnitt 6)
  - Drei Achsen als einfache Balken (Rahmen, Austausch, Tempo), damit sichtbar ist, **woher** der Typ kommt
  - **"Das übernehmen wir in dein Profil":** Kategorien, Format, Stadt und Horizont als anwählbare Chips; vor dem Speichern abwählbar
  - Hat die Person schon ein Profil: Wahl **"Zusammenführen"** (Vorschlag, Standard) oder **"Ersetzen"**
  - Knöpfe: "Empfehlungen ansehen", "Check wiederholen"
- Auf "Für dich" steht der Typ als kleine Markierung ("Dein Typ: …") mit Link zum Wiederholen
- **Löschen:** "Profil löschen" entfernt auch den Typ

### Teil B: Merkliste

- **"Merken"-Knopf** (Stern) auf jeder Eventkarte, mit `aria-pressed`
- Neuer Reiter **"Merkliste (n)"** in der Event-Navigation (`/merkliste`), Zähler am Reiter
- Die Liste zeigt die gemerkten Events nach Datum sortiert, mit **Entfernen** und **"In Kalender"**
- Gespeichert werden **nur die Event-Nummer und ein kleiner Auszug** (Titel, Datum, Ort, Link, Kategorie), damit die Liste auch funktioniert, wenn das Event gerade nicht in der Liste geladen ist
- Events, die **nicht mehr online** sind, bleiben mit Hinweis "nicht mehr in der Liste" sichtbar; **vergangene** Events werden 14 Tage nach Ende automatisch entfernt
- Höchstens 200 Einträge; ist der Speicher gesperrt (privates Fenster), erscheint ein Hinweis statt eines Fehlers
- Die Liste lässt sich als **eine Kalenderdatei** exportieren ("Alle in Kalender")

### Teil C: Kalender-Export (.ics)

- **"In Kalender"** auf Eventkarte und Merkliste lädt eine `.ics`-Datei, die in Apple Kalender, Outlook, Google Kalender und gängigen Apps öffnet
- Die Datei wird **im Browser** erzeugt (kein Server, keine Anfrage)
- Inhalt: Titel, Start und Ende, Ort, Link zum Event, Beschreibung (gekürzt), Quelle, Rückverweis auf die Seite
- **Zeitregeln:**
  - Start um 00:00 Uhr gilt als **unbekannte Uhrzeit** und wird ein **Ganztagstermin** (die Scraper tragen bei reinem Datum 00:00 ein)
  - Mit Uhrzeit: **Ortszeit ohne Zeitzone** ("floating"), das Ende ist `end_date`, sonst Start plus 2 Stunden
  - Mehrtägige Events mit Enddatum bilden einen Termin über alle Tage
- Eine feste, eindeutige Kennung je Event, damit ein erneuter Import den Termin nicht verdoppelt

### Teil D: Begleitendes

- Datenschutzerklärung: Abschnitt zu Profil und Merkliste im Browser (Rechtsgrundlage wie bei "Für dich": für die vom Nutzer gewünschte Funktion unbedingt erforderlich, § 25 Abs. 2 Nr. 2 TDDDG)
- Besucherstatistik: die Pfade `/fuer-dich/check` und `/merkliste` werden mitgezählt (nur der Pfad). Dabei fällt auf, dass auch `/fuer-dich` in der Pfadliste fehlt und bisher nicht gezählt wird; das wird mit korrigiert
- README

## 3. Non-Goals

- **Keine Stellen-Empfehlungen** und keine Änderung an Jobs (Stellen haben gerade keine Priorität). Das Profil speichert die Achsenwerte so, dass sie später für Stellen wiederverwendbar sind
- Keine Konten, kein Sync zwischen Geräten, kein Profil-Link und kein QR-Code (möglicher späterer Schritt)
- Keine Erinnerungs-Mails, keine Push-Nachrichten, kein abonnierbarer Kalender-Feed
- Keine Links in Google oder Outlook über Fremddienste, nur die Datei
- Keine Prozentwerte oder Rangvergleiche mit anderen, keine Weitergabe der Antworten
- Keine Behauptung, der Typ sage etwas über die Persönlichkeit

## 4. Annahmen

- Die Antworten werden **nicht** gespeichert, nur das Ergebnis (Profil, Typ, Achsenwerte). Damit liegen keine zusätzlichen Rohdaten im Browser.
- Event-Nummern bleiben stabil; Events werden vom Server nie umnummeriert.
- Dass die Seite die Uhrzeit nicht kennt (00:00), ist bei vielen Quellen so. Ganztags ist dann die ehrlichere Darstellung als eine erfundene Mitternachtsuhrzeit.
- Floating-Zeiten werden in der Zeitzone der Kalender-App angezeigt. Bei Events im Ausland kann die Uhrzeit dadurch aus Sicht der Person abweichen; die Beschreibung nennt deshalb den Ort.

## 5. Akzeptanzkriterien

**Check**
- AC-1: Der Check besteht aus 9 Fragen, jeweils eine pro Bildschirm, mit Fortschritt und Zurück; jede Frage lässt sich mit Tastatur und Screenreader beantworten.
- AC-2: Gleiche Antworten ergeben immer dasselbe Ergebnis (reine Funktion, Tests).
- AC-3: Jede Antwortkombination ergibt genau einen der 8 Typen und ein gültiges Profil (nur bekannte Kategorien, Format, Horizont 30/60/90).
- AC-4: Auf der Ergebnis-Seite lassen sich Kategorien, Format, Stadt und Horizont vor dem Speichern abwählen; es wird nur Gewähltes übernommen.
- AC-5: "Zusammenführen" ergänzt ein bestehendes Profil, ohne Schlagwörter und bereits gesetzte Städte zu überschreiben; "Ersetzen" ersetzt es vollständig.
- AC-6: Nach dem Speichern zeigt "Für dich" Empfehlungen und den Typ; "Profil löschen" entfernt Profil und Typ.
- AC-7: An den Server geht keine Anfrage mit Antworten, Profil oder Typ (Test prüft alle Anfragen).

**Merkliste**
- AC-8: Der Stern merkt und entmerkt ein Event, der Zustand ist auf Karten, in "Für dich" und in der Merkliste gleich und überlebt Neuladen und Tab-Wechsel (auch in einem zweiten Tab aktualisiert).
- AC-9: Der Reiter zeigt die Anzahl; die Liste ist nach Datum sortiert.
- AC-10: Ein Event, das nicht mehr geladen wird, bleibt mit Hinweis sichtbar; vergangene Events verschwinden 14 Tage nach Ende; über 200 Einträge gibt es einen verständlichen Hinweis.
- AC-11: Gesperrter Speicher erzeugt einen Hinweis und keinen Fehler; die Seite bleibt benutzbar.

**Kalender**
- AC-12: Die Datei ist gültiges iCalendar (CRLF, Zeilenfaltung bei 75 Bytes auch bei Umlauten, Sonderzeichen maskiert, `VERSION`, `PRODID`, `UID`, `DTSTAMP`).
- AC-13: 00:00 ergibt einen Ganztagstermin (Ende = Folgetag), sonst Start/Ende in Ortszeit mit Ende aus `end_date` oder Start plus 2 Stunden; Mehrtägiges deckt alle Tage ab.
- AC-14: Mehrere Events erzeugen eine Datei mit mehreren Terminen; die `UID` ist je Event stabil.
- AC-15: Titel mit Umlauten, Komma, Semikolon, Zeilenumbruch und sehr lange Beschreibung werden korrekt maskiert und gekürzt.
- AC-16: Der Download braucht keine Anfrage an einen Server.

**Allgemein**
- AC-17: Auf 375 px und 1280 px läuft nichts über den Rand, keine Konsolenfehler; Touch-Ziele mindestens 44 px.
- AC-18: Das Startbündel wächst um höchstens 2 KB (Check-Seite lädt erst beim Öffnen).

## 6. Design

### Die 9 Fragen (Entwurf)

| # | Frage | Antworten (ein Tipp) | wirkt auf |
|---|---|---|---|
| 1 | Wie viele Leute sind dir bei einem Event am liebsten? | kleine Runde bis 15 · mittelgroß · große Konferenz | Achse Austausch, Netzwerken |
| 2 | Du kannst dir eins aussuchen. | Workshop zum Mitmachen · Vortrag zum Zuhören · Afterwork zum Quatschen | Workshop & Case Study, Bildung & Vortrag, Networking |
| 3 | Wie intensiv darf es sein? | 24-Stunden-Hackathon · halber Tag · Abendtermin | Achse Tempo, Hackathon |
| 4 | Wo fühlst du dich eher zu Hause? | Karrieretag im Konzern · Gründerszene · beides | Achse Rahmen, Messen & Karrieretage, Start-up & VC, Corporate |
| 5 | Welche Branchen interessieren dich? (mehrfach) | Beratung · Banking & Finance · Start-ups & VC · Industrie & Konzerne · Legal | Kategorien |
| 6 | Was willst du in den nächsten Monaten? | Branche kennenlernen · Kontakte aufbauen · etwas lernen · Praktikum finden | Gewichtung Kategorien |
| 7 | Online oder vor Ort? | lieber vor Ort · gern online · egal | Format, Online-Anteil |
| 8 | In welcher Stadt bist du meistens? | Auswahl aus den Städten der Karte, oder "überall" | Stadt |
| 9 | Wie weit planst du voraus? | nächste 30 Tage · 60 Tage · 90 Tage | Horizont |

Jede Antwort hat feste Punkte auf höchstens drei Achsen; die Zuordnung steht als Tabelle in `lib/check/questions.js` und ist durch Tests abgesichert.

### Die Achsen und 8 Typen

Achsen: **Rahmen** (klare Struktur ↔ offen/Gründerszene), **Austausch** (Lernen ↔ Netzwerken), **Tempo** (ruhig ↔ intensiv). Drei Ja/Nein-Achsen ergeben 8 Typen. Namen und Einzeiler sind ein Vorschlag und im Review noch änderbar (Formulierung als Vorliebe, nicht als Wertung):

| Rahmen | Austausch | Tempo | Typ | Einzeiler |
|---|---|---|---|---|
| Struktur | Netzwerken | intensiv | **Dealmaker** | Karrieretag-Modus an: Visitenkarten raus, Kontakte im Sprint. |
| Struktur | Netzwerken | ruhig | **Netzwerker** | Gute Gespräche statt Gedränge: du baust Beziehungen mit Plan auf. |
| Struktur | Lernen | intensiv | **Case-Junkie** | Je härter der Case, desto besser. Workshops und Probe-Interviews sind dein Ding. |
| Struktur | Lernen | ruhig | **Strategie-Nerd** | Du magst Tiefe: Vorträge, Fachabende und Branchen von allen Seiten. |
| offen | Netzwerken | intensiv | **Pitch-Pirat** | Gründerszene, Demo Days, Pitch Nights: du bist da, wo gerade etwas entsteht. |
| offen | Netzwerken | ruhig | **Kaffee-Connector** | Die besten Kontakte entstehen für dich bei kleinen Runden und Afterwork. |
| offen | Lernen | intensiv | **Techie** | Hackathons, Buildathons, Coding-Nächte: erst bauen, dann reden. |
| offen | Lernen | ruhig | **Tüftler** | Du probierst gern aus, liest dich ein und findest Ecken, die andere übersehen. |

### Dateien

- `client/src/lib/check/questions.js`: Fragen, Antworten, Punkte; `scoring.js`: Antworten → Achsen, Typ, Profilvorschlag; `types.js`: Typen mit Texten
- `client/src/lib/check/merge.js`: Vorschlag in bestehendes Profil übernehmen (Zusammenführen/Ersetzen)
- `client/src/pages/Check.jsx`, `components/check/` (Frage, Fortschritt, Ergebnis)
- `client/src/lib/saved.js`: Merkliste (lesen, merken, entfernen, aufräumen, Speicherereignis für zweiten Tab); `pages/Saved.jsx`; `components/SaveButton.jsx`
- `client/src/lib/ics.js`: iCalendar erzeugen und herunterladen (reine Funktionen und kleiner Download-Helfer)
- `EventCard.jsx`: Knöpfe "Merken" und "In Kalender"; `lib/sections.js`: Reiter "Merkliste"
- `server/src/stats/path.js`, `statsRepo.js`: neue Pfade und Gruppe "Persönlich"
- `Datenschutz.jsx`, README

```
Frage 3 von 9                      ← Zurück
 Wie intensiv darf es sein?
 ┌──────────────────────┐ ┌───────────────┐ ┌───────────────┐
 │ 24-Stunden-Hackathon │ │ Halber Tag    │ │ Abendtermin   │
 └──────────────────────┘ └───────────────┘ └───────────────┘

Ergebnis:  Entdecker
 Rahmen    Struktur ▮▮▮▯▯ offen
 Austausch Lernen   ▮▯▯▯▯ Netzwerken
 Tempo     ruhig    ▮▮▯▯▯ intensiv
 Das übernehmen wir:  [Networking ✓] [Start-up & VC ✓] [Vor Ort ✓] [München ✓] [60 Tage ✓]
 ( ) Zusammenführen  ( ) Ersetzen       [ Ins Profil übernehmen ]
```

## 7. Aufgaben

- [x] T1: Fragen, Punkte, Auswertung zu Achsen und Typ, Profilvorschlag, Zusammenführen: reine Funktionen mit Tests (AC-2, AC-3, AC-5)
- [x] T2: Check-Seiten (Fragen, Ergebnis mit Abwählen, Zusammenführen/Ersetzen), Einstieg auf "Für dich", Typ-Markierung (AC-1, AC-4, AC-6, AC-7)
- [x] T3: `ics.js` mit Tests gegen feste Vergleichsdateien (AC-12 bis AC-15)
- [x] T4: "In Kalender" auf Karte und Merkliste, Download ohne Server (AC-13, AC-16)
- [x] T5: Merkliste: Speicher, Stern, Reiter mit Zähler, Seite, Aufräumen, Zweit-Tab, Fehlerfall (AC-8 bis AC-11)
- [x] T6: Statistik-Pfade, Datenschutzerklärung, README
- [x] T7: Playwright-Tests: Check durchlaufen, Profil im Speicher, keine Anfrage mit Profil; Merkliste; `.ics`-Inhalt; Überlauf mobil und Desktop (AC-1, AC-7, AC-8, AC-17)
- [ ] T8: Nach dem Deploy live prüfen; eine `.ics` in Apple Kalender, Outlook und Google Kalender importieren (durch Sie)

Vorschlag für die PRs: **PR 1** Kalender-Export (T3, T4, T6 teilweise), **PR 2** Merkliste (T5), **PR 3** Arbeitsstil-Check (T1, T2). So ist der Kalender-Export, der Ihnen am wichtigsten war, am schnellsten live.

## 8. Testplan

| Aufgabe | Prüfung |
|---|---|
| T1 | Node-Tests: alle Antworten haben Punkte, alle 8 Typen erreichbar, jede Kombination liefert gültiges Profil |
| T3 | Node-Tests gegen feste Vergleichstexte, inklusive Faltung bei Umlauten und Maskierung |
| T2, T4, T5 | lokal im Browser, mobil und Desktop |
| T7 | `npx playwright test`, im CI |
| T8 | live; Import in echte Kalender-Apps |

## 9. Risiken

- **Typnamen und Texte** wirken schnell beliebig oder wertend. Darum Formulierungen als Vorlieben ("magst eher …"), nicht als Eigenschaften der Person.
- **Floating-Zeiten** können bei Auslandsevents um Stunden abweichen. Der Ort steht in Titel und Beschreibung.
- **`localStorage` pro Browser:** Wer den Browser wechselt oder Daten löscht, verliert Profil und Merkliste. Das steht auf beiden Seiten als Hinweis. Ein Profil-Link wäre die spätere Lösung.
- **Zählung der Merkliste** am Reiter muss mit mehreren Tabs konsistent bleiben (Speicherereignis).

## 10. Offene Fragen für das Review

Keine. Entschieden: kreativere Typnamen (Dealmaker, Netzwerker, Case-Junkie, Techie usw., im PR-Review noch änderbar), Zusammenführen als Standard, Merkliste als eigener Reiter, Ganztags statt Mitternacht mit 2 Stunden Standarddauer, Reihenfolge Kalender, Merkliste, Check.

## 11. Änderungsprotokoll

- v1 (2026-12-07): Erstentwurf. Stellen-Empfehlungen ausgeklammert (keine Priorität).
- v1.1 (2026-12-07): Freigegeben. Typnamen überarbeitet (kreativer, an Beispielen des Betreibers: Netzwerker, Case-Junkie, Techie); alle übrigen Vorschläge übernommen.
- v1.2 (2026-12-07): PR 1 (Kalender-Export, T3 und T4) umgesetzt. Titel mit Zeilenumbruch werden zu einer Zeile zusammengezogen; die Beschreibung behält Absätze. Events ohne gültiges Datum bekommen keinen Kalenderknopf.
- v1.3 (2026-12-07): PR 2 (Merkliste, T5) umgesetzt. Auf Wunsch des Betreibers stehen "In Kalender" und der Stern jetzt als Symbole rechtsbündig in einer Zeile mit der Quelle (statt eines Textknopfs unter der Karte); beide haben 44 px Trefferfläche. Statistik-Pfade `/fuer-dich` und `/merkliste` ergänzt (Gruppe "Für dich & Merkliste"); `/fuer-dich/check` folgt mit PR 3. Datenschutzerklärung um Merkliste und Kalenderdateien ergänzt.
- v1.4 (2026-12-07): PR 3 (Arbeitsstil-Check, T1, T2, T6, T7) umgesetzt. Abweichungen und Ergänzungen: (1) Bei der Mehrfachauswahl der Branchen darf man auch nichts wählen (wie im Fragetext versprochen); die Tests deckten auf, dass "Weiter" sonst gesperrt war. (2) Einzelauswahl springt bei Klick oder Tipp nach 0,2 s weiter, per Tastatur nicht; "Weiter" und "Zurück" gibt es immer. (3) Gleichstand auf einer Achse: der erste Ausschlag in der Reihenfolge der Fragen entscheidet, sonst gilt der Standard Struktur, Netzwerken, ruhig; das Ergebnis weist darauf hin. (4) Der Typ steht im Profil unter `style` (Typ, drei Achsenwerte, Datum), die Antworten selbst werden nicht gespeichert. (5) Die Kennungen der Typen liegen in einer eigenen kleinen Datei, damit das Hauptbündel nicht um die Typtexte wächst; die Check-Seite lädt erst beim Öffnen. (6) Statistikpfad `/fuer-dich/check` ergänzt.
