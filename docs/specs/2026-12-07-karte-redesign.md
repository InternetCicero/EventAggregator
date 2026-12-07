# Spec: Kartenansicht modernisieren (Glas-Optik, flüssige Bedienung)

- **Status:** In Review
- **Version:** 1
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-07
- **Approved:** 2026-12-07
- **Baut auf:** `2026-12-05-event-karte.md` (live)

## 1. Problem

Aus dem Live-Stand (Screenshot vom 07.12.2026):

- Die Karte ist ein kleiner Kasten (28 rem) mitten in der Seite, daneben eine Liste, die für sich scrollt. Auf dem Handy scrollt die Seite und die Karte gegeneinander.
- Ein Klick in der Städteliste wählt die Stadt, **bewegt aber die Karte nicht**; die gewählte Stadt kann außerhalb des Ausschnitts liegen.
- **Zoom per Mausrad ist aus**, die +/−-Knöpfe sind winzig, "DACH"/"Europa" stehen weit ab von der Karte.
- Nahe Städte (Ruhrgebiet, Niederlande) **überdecken sich**, ohne Möglichkeit, sie aufzufächern.
- Die Optik ist nüchtern: weiße Kästen mit Rand, dunkelblaue Kreise.

## 2. Ziel

Eine Karte, die sich wie eine moderne Karten-App anfühlt: groß, flüssig, mit schwebenden, durchscheinenden Bedienelementen (Glas-Optik, "Liquid Glass"-Stil), und die Filter, Liste und Events sauber darüber legt statt daneben zu quetschen.

## 3. Scope

**Layout (nur Kartenansicht, nicht der Rest der Seite)**
- **Vollflächige Karte** unter der Kopfzeile, Höhe = Bildschirm minus Kopfzeile (`100dvh`). In der Kartenansicht scrollt die Seite nicht; nichts kämpft mehr um das Scrollen
- **Schwebende Glas-Elemente** über der Karte: abgerundet, leicht durchscheinend mit Unschärfe, feiner Rand, weicher Schatten
  - oben links: Suche und Filter (kompakte Leiste, Tags aufklappbar)
  - oben rechts: Zoom-Knöpfe plus "Auf Ergebnisse zoomen" und Umschalter DACH / Europa, **in einer Gruppe**, mindestens 44 px groß
  - rechts (Desktop) bzw. unten als **Karten-Schublade** (Handy): Städteliste und Events der gewählten Stadt
  - unten links: Knopf "Liste" (wie heute)
- **Schublade am Handy** mit drei Rastpunkten (eingeklappt, halb, voll), per Wischen oder Tippen; die Karte bleibt dahinter bedienbar
- **Vor der Einwilligung:** statt leerem Kasten eine ruhige Platzhalter-Fläche mit dem Einwilligungshinweis als Glas-Karte in der Mitte; Liste und Schublade funktionieren schon

**Bedienung der Karte**
- **Mausrad, Doppelklick und Pinch zoomen** direkt, Ziehen verschiebt; Tastatur: Pfeile und `+`/`-`
- **Klick auf eine Stadt** (Punkt oder Liste) fliegt sanft hin, zoomt auf Stadtebene, wählt die Stadt und öffnet ihre Events in der Schublade
- **Zusammenfassen nahe beieinander liegender Punkte** (Cluster mit Summe, Klick zoomt hinein, Rest fächert sich auf)
- **Beim Ändern der Filter** passt sich der Ausschnitt den Ergebnissen an (abschaltbar, sobald man selbst bewegt hat)
- **Punkte als Glas-Pillen** mit Zahl, gewählte Stadt hervorgehoben, ruhiger Hover- und Fokus-Zustand
- "Zurück zur Übersicht" kehrt zum Gesamtausschnitt zurück

**Optik**
- Gemeinsame Gestaltungswerte (Unschärfe, Transparenz, Radien, Schatten) als CSS-Variablen, damit sie später auf der ganzen Seite nutzbar sind
- Rückfall für Browser ohne `backdrop-filter` und bei der Einstellung "Transparenz reduzieren": deckende Flächen
- `prefers-reduced-motion`: keine Flugbewegungen, Sprung statt Animation
- Text auf Glas bleibt gut lesbar (Kontrast mindestens 4,5 : 1, auch über dunklen Kartenstellen)

## 4. Non-Goals

- Kein Umbau der übrigen Seiten (Liste, Jobs, Materialien, Admin); die Gestaltungswerte werden nur vorbereitet (siehe offene Frage 1)
- Keine anderen Kartenanbieter, keine Standortabfrage, keine Routen
- Keine Änderung an Datenerfassung, Server oder Einwilligungslogik (bleibt: erst nach Klick laden)
- Kein 3D, keine Neigung, kein echtes AR

## 5. Annahmen

- "AR liquid display" verstehe ich als **Apples Liquid-Glass-Stil**: durchscheinende, unscharfe, abgerundete Flächen, die über dem Inhalt schweben. Falls etwas anderes gemeint war, bitte sagen.
- Neues Paket: `leaflet.markercluster` (npm, MIT-Lizenz) für das Zusammenfassen. Ohne Einwilligung wird es wie Leaflet nicht geladen.
- Eine Karte, die die ganze Bildschirmhöhe nutzt, ist die Voraussetzung dafür, dass Mausrad-Zoom nicht mit dem Seiten-Scrollen kollidiert.

## 6. Akzeptanzkriterien

- AC-1: In der Kartenansicht füllt die Karte die Höhe unter der Kopfzeile aus (mindestens 70 % des Bildschirms auf 1280 × 800 und 375 × 812); die Seite scrollt dort nicht, ein Zurück zur Liste stellt das Scrollen wieder her.
- AC-2: Mausrad, Doppelklick, Pinch und Tastatur zoomen; Zoom-Knöpfe, Gesamtansicht und DACH/Europa liegen gruppiert an einer Stelle und sind mindestens 44 × 44 px groß.
- AC-3: Klick auf eine Stadt in Karte oder Liste bewegt die Karte dorthin (Stadtebene), markiert sie und zeigt ihre Events in der Schublade.
- AC-4: Nahe Punkte werden zu Clustern mit Summe zusammengefasst; Klick auf ein Cluster zoomt hinein, bei voller Vergrößerung fächern sich Punkte am selben Ort auf; die Summen stimmen mit der Städteliste.
- AC-5: Ändern der Filter passt den Ausschnitt an die Ergebnisse an, solange der Nutzer die Karte nicht selbst bewegt hat; "Auf Ergebnisse zoomen" stellt das jederzeit her.
- AC-6: Am Handy hat die Schublade drei Rastpunkte, lässt sich wischen und per Tastatur/Knopf bedienen; die Karte dahinter bleibt nutzbar.
- AC-7: Ohne Einwilligung keine Anfragen an OpenStreetMap (Test bleibt); die Platzhalterfläche mit Einwilligungskarte, Städteliste und Schublade funktionieren.
- AC-8: Glas-Flächen haben einen Rückfall ohne `backdrop-filter` und bei "Transparenz reduzieren"; bei `prefers-reduced-motion` gibt es keine Flugbewegung.
- AC-9: Kontrast aller Texte auf Glas mindestens 4,5 : 1 (automatisch geprüft gegen helle und dunkle Kartenstellen).
- AC-10: Alles per Tastatur bedienbar (Reihenfolge: Suche, Filter, Zoom, Liste, Schublade); gewählte Stadt wird Screenreadern angesagt.
- AC-11: Auf 375 px und 1280 px läuft nichts über den Rand, keine Konsolenfehler; Playwright-Tests wie bisher mit nachgebildeten Kartenbildern.
- AC-12: Das Startbündel wächst um höchstens 1 KB; Karten-Code und `leaflet.markercluster` laden erst nach der Einwilligung.

## 7. Design (Skizze)

```
Desktop
┌────────────────────────────────────────────────────────────────┐
│ ╭ Suche … ▾ Filter ╮                      ╭ + ╮ ╭ DACH│Europa ╮│
│ ╰─────────────────╯                      ╰ − ╯ ╰ ⤢ alle ──────╯│
│              ⬤ 22        ⬤ 12  ╭────────────────────────╮      │
│    vollflächige Karte           │ München            22   │      │
│         ⬤ 3                     │ Berlin             12   │      │
│                                 │ London             11   │      │
│ ╭ ☰ Liste ╮                     ╰────────────────────────╯      │
└────────────────────────────────────────────────────────────────┘
Handy: Karte vollflächig, Suche oben, unten die Schublade (Ziehgriff ─── , Stadtliste → Events)
```

- Gestaltungswerte als Variablen: `--glass-bg`, `--glass-blur`, `--glass-border`, `--glass-shadow`, `--radius-lg`
- `components/map/`: `MapShell` (Vollfläche), `GlassPanel`, `MapControls`, `Drawer` (Schublade), `ClusterLayer` in `OsmMap`
- Reine Hilfsfunktionen (Ausschnitt aus Ergebnissen, Rastpunkte der Schublade) in `lib/geo/` mit Tests

## 8. Aufgaben

- [x] T1: Gestaltungswerte und `GlassPanel` mit Rückfällen (AC-8, AC-9)
- [x] T2: Vollflächiges Layout, Platzhalter mit Einwilligungskarte, Kopfzeile bleibt (AC-1, AC-7)
- [x] T3: Bedienung: Zoom-Gruppe, Mausrad/Pinch/Tastatur, Flug zur Stadt, Anpassen an Ergebnisse (AC-2, AC-3, AC-5)
- [x] T4: Cluster mit `leaflet.markercluster` (AC-4, AC-12)
- [x] T5: Schublade mit Rastpunkten, Desktop-Seitenpanel (AC-6, AC-10)
- [x] T6: Playwright-Tests, Kontrastprüfung, Screenshots mobil und Desktop (AC-9, AC-11)
- [ ] T7: README, nach dem Deploy live prüfen

## 9. Testplan

| Aufgabe | Prüfung |
|---|---|
| T1, T6 | Kontrast per Skript gegen helle und dunkle Hintergründe, Screenshots |
| T2, T3 | Playwright: Höhe der Karte, Zoom per Rad und Tastatur (angeforderte Kachel-Zoomstufen), Flug zur Stadt |
| T4 | Playwright: Clusterzahlen gleich Summe der Städteliste |
| T5 | Playwright mobil: Rastpunkte per Tastatur und Wischen |
| T7 | live: Karte nach Einwilligung bedienen |

## 10. Offene Fragen für das Review

Keine. Entschieden: nur die Kartenansicht, Liquid-Glass-Stil, Seite scrollt in der Karte nicht, `leaflet.markercluster`.

## 11. Änderungsprotokoll

- v1 (2026-12-07): Erstentwurf nach Feedback ("cleaner, moderner, Bedienung klobig").
- v1.1 (2026-12-07): Freigegeben, alle Vorschläge übernommen. T1 bis T6 umgesetzt. Abweichungen: (1) Die Quellenangabe steht als eigene Glas-Zeile unten links, dauerhaft sichtbar und einzeilig; "Karte wieder ausblenden" liegt am Ende der Städteliste in der Schublade, damit die Quellenzeile am Handy die eingeklappte Schublade nicht verdeckt. (2) Schnelle Klicks auf +/- sammeln sich zu einer Zoomanimation (Leaflet verwirft sonst Klicks während der Animation). (3) Die Playwright-Tests deckten auf, dass Knöpfe im Schubladenkopf (z. B. "← Alle Städte") am Handy durch das Wischen-Greifen nicht klickbar waren; behoben. (4) Karten-Styles liegen in `components/map/map.css` und laden erst mit der Karte; das Startbündel wächst um 0,2 KB (JS), CSS wird kleiner.
