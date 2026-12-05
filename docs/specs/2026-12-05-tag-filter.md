# Spec: Tag-Filter mit Mehrfachauswahl

- **Status:** In Review
- **Version:** 1
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-05
- **Approved:** 2026-12-05

## 1. Problem

Stand live am 05.12.2026 (170 kommende Events):

- Der Tag-Filter ist eine **Einfachauswahl** in einem Dropdown ("Schlagwort").
- Er ist hinter **"Weitere Filter"** versteckt.
- Die **Tags auf den Eventkarten** sehen wie Knöpfe aus, reagieren aber nicht.
- Im Dropdown sieht man nicht, **wie viele Events** hinter einem Tag stehen. Es listet auch Tags ohne kommende Events.
- Es gibt **Doppelungen** (`uni` und `universität`, je 9 Events; `strategy&` und `strategyand`).
- Filter stehen **nicht in der Adresse**: Man kann eine Auswahl nicht teilen, und nach "Zurück" ist sie weg.

## 2. Ziel

Mehrere Tags mit je einem Klick wählen und abwählen, sichtbar ohne Umweg, mit ehrlicher Trefferzahl.

## 3. Scope

- **Tag-Leiste** direkt unter Suche und Kategorie, ohne Aufklappen: die häufigsten 10 Tags als umschaltbare Knöpfe mit Anzahl, z. B. `hackathon 61`
- **"Alle Tags (n)"** klappt die vollständige Liste auf, mit eigenem Suchfeld
- **Mehrfachauswahl mit ODER:** Ein Event passt, wenn es mindestens einen der gewählten Tags hat. Mit den übrigen Filtern (Suche, Kategorie, Zeitraum, Format) gilt UND
- **Anzahlen passen zu den übrigen Filtern.** Tags ohne Treffer werden ausgeblendet; gewählte Tags bleiben immer sichtbar
- **Tags auf den Eventkarten sind anklickbar** und schalten denselben Filter
- Gewählte Tags erscheinen als **entfernbare Chips** in der Trefferzeile; "Alle zurücksetzen" leert sie
- **Auswahl steht in der Adresse** (`/?tag=consulting&tag=networking`): teilbar, "Zurück" funktioniert
- **Doppelte Schreibweisen zusammenführen** (`uni` → `universität`, `strategyand` → `strategy&`) über eine kleine feste Liste: beim Anzeigen und Filtern, die Datenbank bleibt unverändert
- Das alte Dropdown "Schlagwort" entfällt; "Format" bleibt unter "Weitere Filter"

## 4. Non-Goals

- Keine Mehrfachauswahl für Kategorie, Format oder Zeitraum (siehe offene Frage 2)
- Keine Änderung an Datenbank, Scraper oder Quellen; kein Bearbeiten von Tags im Admin
- Kein UND-Modus ("alle gewählten Tags")
- Keine anderen Filter in der Adresse (nur Tags)
- Keine Änderung an "Für dich", Jobs oder Materialien

## 5. Annahmen

- Die Tag-Filterung passiert **im Browser**: Die Seite lädt die Events nach den übrigen Filtern und filtert und zählt die Tags selbst. Bei einigen hundert Events ist das schnell genug, und der Server bleibt unverändert (`?tag=` der API funktioniert weiter).
- Tags werden klein geschrieben gespeichert (bestehendes Verhalten).

## 6. Akzeptanzkriterien

- AC-1: Zwei oder mehr Tags lassen sich gleichzeitig wählen; angezeigt werden die Events mit mindestens einem davon.
- AC-2: Erneuter Klick auf einen gewählten Tag (Leiste, Karte oder Chip) wählt ihn ab.
- AC-3: Die Tag-Leiste ist ohne weiteren Klick sichtbar, sortiert nach Häufigkeit, höchstens 10 Einträge plus gewählte Tags.
- AC-4: Die Zahl am Tag entspricht der Zahl der Events, die unter den übrigen Filtern diesen Tag tragen.
- AC-5: "Alle Tags" zeigt jeden Tag mit mindestens einem Treffer; das Suchfeld grenzt die Liste ein.
- AC-6: Die Auswahl steht als `tag`-Parameter in der Adresse; Neuladen und ein geteilter Link stellen sie her, "Zurück" macht den letzten Schritt rückgängig.
- AC-7: Ein Link mit unbekanntem Tag zeigt den Chip zum Entfernen und "Keine Events gefunden", ohne Fehler.
- AC-8: `uni` und `universität` erscheinen als ein Tag mit gemeinsamer Zahl; ein Event mit beiden zählt einmal.
- AC-9: Tags sind mit Tastatur bedienbar und melden ihren Zustand (`aria-pressed`).
- AC-10: Auf 375 px und 1280 px läuft nichts über den Rand, auch bei sehr langen Tags; keine Konsolenfehler.

## 7. Design

- `client/src/lib/tagFilter.js` (neu, reine Funktionen): Schreibweisen zusammenführen, zählen, filtern, Adresse lesen und schreiben
- `client/src/components/TagBar.jsx` (neu): Leiste, "Alle Tags", Suchfeld
- `EventList.jsx`: Tags aus der Adresse (`useSearchParams`), Events ohne Tag-Parameter laden, im Browser filtern; nur neu laden, wenn sich die übrigen Filter ändern
- `EventCard.jsx`: Tags als Knöpfe, wenn ein Umschalt-Handler übergeben wird (sonst wie bisher, damit andere Ansichten unverändert bleiben)
- `EventFilters.jsx`, `lib/eventFilters.js`: Dropdown entfernen, `tag` wird zur Liste

```
[ Suche …                          ] [ Alle Kategorien ▾ ] [ Weitere Filter ▸ ]
Tags: (karriere 92) (■ hackathon 61) (coding 61) (■ consulting 4) (bcg 10) … [Alle Tags (28) ▾]
14 Events   [#hackathon ×] [#consulting ×]   Alle zurücksetzen
```

## 8. Aufgaben

- [x] T1: `tagFilter.js` mit Tests (AC-1, AC-4, AC-8)
- [x] T2: `TagBar.jsx`, Umbau von `EventList`, `EventFilters`, Adresse (AC-1 bis AC-7)
- [x] T3: Anklickbare Tags auf den Karten, Tastatur und `aria-pressed` (AC-2, AC-9)
- [x] T4: Playwright-Tests (Mehrfachauswahl, geteilter Link, "Zurück", Überlauf mobil und Desktop) (AC-6, AC-10)
- [ ] T5: Nach dem Deploy live prüfen

## 9. Testplan

| Aufgabe | Prüfung |
|---|---|
| T1 | Node-Tests mit festen Eventlisten |
| T2, T3 | lokal im Browser, mobil und Desktop |
| T4 | `npx playwright test`, im CI |
| T5 | live: zwei Tags wählen, Link neu öffnen |

## 10. Offene Fragen für das Review

1. **ODER-Verknüpfung** (mehr Tags = mehr Treffer), wie vorgeschlagen?
2. **Kategorie** auch mehrfach wählbar machen? Vorschlag: erst nur Tags.
3. **Quellen-Tags** (`hackathonhub`, `e-fellows`, `hhl`, `börsen-zeitung`) aus der Tag-Leiste ausblenden? Sie sagen, woher ein Event stammt, nicht worum es geht. Vorschlag: in der Top-10-Leiste ausblenden, unter "Alle Tags" weiter wählbar.
4. **Zusammenführen:** reicht die feste Liste (`uni`/`universität`, `strategyand`/`strategy&`), oder sollen weitere dazu?

## 11. Änderungsprotokoll

- v1 (2026-12-05): Erstentwurf.
- v1.1 (2026-12-05): Freigegeben: ODER-Verknüpfung, nur Tags mehrfach wählbar, Herkunfts-Tags nicht in der kurzen Leiste, aber gezielt filterbar ("Alle Tags" mit Suche), feste Zusammenführungsliste. T1 bis T4 umgesetzt.
