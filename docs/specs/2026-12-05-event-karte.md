# Spec: Kartenansicht für Events

- **Status:** In Review
- **Version:** 1.1
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-05
- **Approved:** 2026-12-05
- **Baut auf:** `2026-12-05-tag-filter.md` (PR #31 vorher mergen)

## 1. Ziel

Auf einen Blick sehen, **wo** die kommenden Events stattfinden, und von einem Ort direkt zu den Events dort kommen.

## 2. Ausgangslage (live, 05.12.2026)

- 170 kommende Events, 81 verschiedene Ortstexte, keine Koordinaten gespeichert
- Rund 24 Events sind als online markiert, 7 haben keinen Ort
- Viele Orte haben die Form "Stadt, Länderkürzel" (`London, GB`), manche sind Adressen (`Konferenzzentrum München (…)`), nennen mehrere Städte (`Berlin, Düsseldorf und Frankfurt am Main`) oder sind gar kein Ort (`Vor Ort`, `04.03.2027 | 09:00 - 17:00 Uhr`)
- Schwerpunkt Europa, einzelne Events außerhalb (Japan, "Americas")

## 3. Scope

- **Knopf "Karte" unten links**, schwebend, nur auf der Event-Übersicht; in der Kartenansicht heißt er **"Liste"** und führt zurück
- **Eigene Ansicht** unter `/?ansicht=karte`: Die Filter (Suche, Kategorie, Tags, Zeitraum, Format) bleiben beim Wechsel erhalten und wirken auf die Karte
- **OpenStreetMap-Karte erst nach Einwilligung:** Vorher steht an ihrer Stelle ein Hinweis (wer bekommt welche Daten) mit dem Knopf **"Karte laden"**. Bis dahin geht keine Anfrage an OpenStreetMap
- **Wahl merken** (Häkchen, nicht vorausgewählt): Nur dann wird die Einwilligung im Browser gespeichert. Unter der Karte steht **"Karte wieder ausblenden"** als Widerruf, der auch die gespeicherte Wahl löscht
- **Startausschnitt DACH**, frei zoom- und verschiebbar; Knöpfe "DACH" und "Europa"
- **Ein Punkt je Stadt**, Größe nach Anzahl, mit Zahl; Klick zeigt darunter deren Eventkarten
- **Städteliste** (Stadt, Anzahl): funktioniert **auch ohne Einwilligung**, ist per Tastatur und Screenreader bedienbar
- **Ehrliche Restzahlen:** "online", "ohne zuordenbaren Ort", jeweils anklickbar mit Liste. Orte außerhalb Europas erscheinen auf der Karte, wenn sie in der Städtetabelle stehen
- **Ortserkennung im Browser** über eine mitgelieferte Städtetabelle (rund 80 Städte und bekannte Veranstaltungsorte mit Koordinaten, Schreibweisen wie `Munich`/`München`, `Wien`/`Vienna`); mehrere genannte Städte zählen bei jeder
- **Datenschutzerklärung:** neuer Abschnitt "Karte (OpenStreetMap)"

## 4. Non-Goals

- Keine Google-Karten, keine anderen Kartenanbieter
- Kein Geocoding-Dienst (Ortstexte werden an niemanden geschickt), keine Standortabfrage beim Besucher, keine "Events in meiner Nähe"
- Keine Adressgenauigkeit: Punkte stehen auf der Stadtmitte
- Keine Änderung an Datenbank, Server, Scraper oder Admin
- Keine Karte für Stellen oder für "Für dich"

## 5. Annahmen und Datenschutz

- **Was beim Laden der Karte passiert:** Der Browser holt Kartenkacheln direkt bei `tile.openstreetmap.org` (OpenStreetMap Foundation, Vereinigtes Königreich). Dabei erfährt der Anbieter IP-Adresse, Browserkennung, die aufrufende Domain und den betrachteten Ausschnitt.
- **Rechtsgrundlage** (keine Rechtsberatung): Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO durch den Klick; das Merken der Wahl geschieht nur auf ausdrücklichen Wunsch. Bei Zweifeln vor dem Livegang prüfen lassen.
- **Datensparsam:** Als Referrer wird nur die Domain gesendet, nie Pfad oder Filter.
- **Nutzungsregeln von OpenStreetMap:** sichtbare Quellenangabe "© OpenStreetMap-Mitwirkende", gültiger Referrer, nur normale Nutzung ohne Vorabladen. Der Kachelserver ist spendenfinanziert und gibt keine Verfügbarkeitsgarantie; bei stark wachsender Nutzung wäre ein anderer Kachelanbieter nötig. Die Regeln werden in T2 gegen die aktuelle Seite geprüft.
- **Neues Paket:** nur `leaflet` (npm, BSD-Lizenz). Die ursprünglich genannten `world-atlas`, `d3-geo`, `topojson-client` entfallen.
- Karte und `leaflet` werden erst nach der Einwilligung nachgeladen.
- Neue Städte, die ein Scraper findet, erscheinen so lange unter "ohne zuordenbaren Ort", bis sie in der Tabelle ergänzt sind.

## 6. Akzeptanzkriterien

- AC-1: Der Knopf "Karte" steht unten links, verdeckt am Seitenende weder Inhalt noch Fußzeile und ist mit Tastatur erreichbar.
- AC-2: Wechsel zwischen Liste und Karte behält alle Filter; `/?ansicht=karte&tag=consulting` stellt Ansicht und Tags wieder her; "Zurück" funktioniert.
- AC-3: **Ohne Klick auf "Karte laden" geht keine einzige Anfrage an fremde Server** (Test).
- AC-4: Ohne Häkchen ist die Einwilligung nach dem Neuladen weg; mit Häkchen bleibt sie; "Karte wieder ausblenden" löscht sie und beendet das Nachladen.
- AC-5: Die Quellenangabe von OpenStreetMap ist sichtbar; als Referrer geht nur die Domain mit.
- AC-6: Jede erkannte Stadt hat einen Punkt mit der Zahl ihrer Events unter den aktuellen Filtern; die Karte startet auf DACH.
- AC-7: Schreibweisen werden zusammengeführt (`München`, `Munich, DE`, `Konferenzzentrum München (…)` ergeben eine Stadt); ein Event zählt je Stadt einmal.
- AC-8: Online-Events und Events ohne erkennbaren Ort werden gezählt und sind als Liste aufrufbar. Kein Event verschwindet stillschweigend.
- AC-9: Städteliste und Eventanzeige funktionieren auch ohne Einwilligung.
- AC-10: Lädt die Karte nicht (offline, Anbieter gestört), erscheint ein Hinweis; Liste und Städte bleiben nutzbar.
- AC-11: Auf 375 px und 1280 px läuft nichts über den Rand, keine Konsolenfehler; Punkte haben mindestens 32 px Klickfläche.
- AC-12: Das Startbündel der Seite wächst um höchstens 5 KB (komprimiert).

## 7. Design

- `client/src/lib/geo/cities.js`: Städtetabelle (Name, Land, Breite, Länge, Aliasse)
- `client/src/lib/geo/locate.js`: Ortstext → Städte / online / unbekannt (reine Funktionen, Tests mit den echten Ortstexten)
- `client/src/lib/geo/consent.js`: Einwilligung lesen, merken, widerrufen
- `client/src/components/map/`: `MapView.jsx`, `MapConsent.jsx`, `OsmMap.jsx` (per `React.lazy`, lädt `leaflet`), `CityList.jsx`, `MapToggle.jsx`
- `EventList.jsx`: Ansicht aus der Adresse, gleiche Filter und Daten wie die Liste
- `Datenschutz.jsx`: Abschnitt "Karte (OpenStreetMap)"

```
[ Suche … ] [ Kategorie ▾ ] [ Weitere Filter ]
Tags: …
┌──────────────────────────────┐  München        19
│  Karte von OpenStreetMap     │  London         16
│  Beim Laden erhält OSM Ihre  │  Berlin         11
│  IP-Adresse … (Datenschutz)  │  Frankfurt       8
│  [ Karte laden ]             │  …
│  ☐ Wahl merken               │
└──────────────────────────────┘
24 online · 9 ohne zuordenbaren Ort
(≡ Liste)  ← schwebend unten links
```

## 8. Aufgaben

- [x] T1: Städtetabelle und Ortserkennung mit Tests gegen die aktuellen Ortstexte (AC-7, AC-8)
- [x] T2: Nutzungsregeln prüfen, Einwilligung, Karte mit `leaflet`, Fehlerfall (AC-3 bis AC-6, AC-10, AC-12)
- [x] T3: Städteliste, Restlisten, Knopf unten links, Ansicht in der Adresse (AC-1, AC-2, AC-8, AC-9)
- [x] T4: Datenschutzerklärung und README
- [x] T5: Playwright-Tests: keine fremden Anfragen vor dem Klick, Merken und Widerruf, Überlauf (Kacheln werden im Test nachgebildet) (AC-3, AC-4, AC-11)
- [ ] T6: Nach dem Deploy live prüfen

## 9. Testplan

| Aufgabe | Prüfung |
|---|---|
| T1 | Node-Tests mit echten Ortstexten, Anteil nicht erkannter Orte dokumentieren |
| T2, T3 | lokal mit Live-Daten, Screenshots mobil und Desktop |
| T5 | `npx playwright test`, im CI ohne Anfragen an OpenStreetMap |
| T6 | live: Netzwerkanfragen vor und nach dem Klick |

## 10. Offene Fragen für das Review

Keine. Entschieden: OpenStreetMap mit Einwilligungsklick, Knopf nur auf der Event-Übersicht, Startausschnitt DACH.

## 11. Änderungsprotokoll

- v1 (2026-12-05): Erstentwurf.
- v1.1 (2026-12-05): Nach Review auf OpenStreetMap mit Einwilligungsklick umgestellt (statt selbst gehosteter Karte), Start DACH; Paket nur noch `leaflet`.
- v1.2 (2026-12-05): Freigegeben, T1 bis T5 umgesetzt. Nutzungsregeln und Anschrift gegen die OpenStreetMap-Seiten geprüft; Link "Kartenfehler melden" ergänzt. Mit den Live-Daten (170 Events): 49 Städte, 23 online, 21 ohne zuordenbaren Ort (v. a. "Vor Ort", leer, Datumsangaben im Ortsfeld, "Hybrid").
- v1.3 (2026-12-07): Klick auf einen Punkt zoomt auf Stadtebene (Zoomstufe 11) hinein; ist der Nutzer schon näher dran, bleibt der Zoom.
