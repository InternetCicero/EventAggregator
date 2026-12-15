# Student Hub

Website (student.laurenz-polanski.de) zum Sammeln und Anzeigen von Karriere-Events und empfohlenen Stellen (Praktika, Werkstudentenjobs, Einstiegsjobs). Events werden manuell eingereicht oder automatisch von konfigurierten Websites gescrapt, Stellen werden eingereicht und moderiert. Kein API-Key, keine KI beteiligt.

## Struktur

- `server/` — Node.js/Express-Backend mit SQLite (better-sqlite3), REST-API, Scraper (Cheerio, CSS-Selektoren) und Admin-Endpunkten (Basic Auth)
- `client/` — React-Frontend (Vite): öffentliche Übersicht mit Filtern, Einreichungsformular, Admin-Dashboard

## Starten

**Backend** (läuft auf http://localhost:4000):
```bash
cd server
cp .env.example .env
npm install
npm run dev
```
`ADMIN_USER` und `ADMIN_PASSWORD` in `.env` selbst setzen (Pflicht: ohne beide und mit `changeme` startet der Server nicht, Passwort ab 12 Zeichen empfohlen).

**Frontend** (läuft auf http://localhost:5173, proxied `/api` zu Port 4000):
```bash
cd client
npm install
npm run dev
```

> Hinweis für Windows/`cmd.exe`: Befehle immer einzeln ausführen, keine Zeilen mit `#`-Kommentar dahinter copy-pasten — `cmd.exe` interpretiert `#` nicht als Kommentarzeichen und reicht den Rest der Zeile als zusätzliche Argumente durch, was zu einem `CACError: Unused args…` von Vite führt. In PowerShell/bash/zsh ist das kein Problem.

## Funktionen

- **Übersicht** (`/`): Events gruppiert nach Datum, filterbar nach Kategorie, Tag, Zeitraum, Volltextsuche
- **Event hinzufügen** (`/einreichen`): drei Wege, alle landen als "pending" in der Moderationswarteschlange
  - **Link**: Seite wird abgerufen, schema.org-JSON-LD (`Event`) bzw. Open-Graph-Tags werden als Vorbefüllung genutzt — Nutzer prüft/ergänzt danach im Formular
  - **Screenshot**: Bild wird per lokaler OCR (Tesseract, Deutsch+Englisch) in Text umgewandelt; der erkannte Text wird zur Übertragung ins Formular angezeigt (keine automatische Feldzuordnung, keine KI)
  - **Formular**: alles manuell eintragen (Titel, Beschreibung, Kategorie, Datum, Ort, Anmeldungslink, Tags)
- **Admin** (`/admin`, Basic Auth): Events freigeben/ablehnen/löschen, Scraper-Quellen anlegen/bearbeiten/löschen/manuell ausführen
- **Automatisches Scraping**: pro Quelle werden CSS-Selektoren definiert (Listen-Element, Titel, Datum, Ort, Link, Beschreibung); optional per Checkbox mit Headless-Browser-Rendering (Playwright) für Seiten, die Events per JavaScript nachladen. Ein Cron-Job läuft alle 6 Stunden (`server/src/index.js`) und ruft alle aktiven Quellen ab. Gescrapte Events landen ebenfalls zuerst als "pending".
- Duplikate innerhalb einer Quelle werden über die Event-URL (und den Titel) erkannt und übersprungen.
- **Duplikate über mehrere Quellen** (Spec: [docs/specs/2026-11-03-event-duplikate.md](docs/specs/2026-11-03-event-duplikate.md)): Events gelten als dasselbe Event, wenn sie am selben Kalendertag liegen, die Orte nicht widersprechen und die normalisierten Titel (ohne Reihenfolge, Füllwörter, Jahreszahlen, Akzente) zu mindestens 90 % übereinstimmen. Dann wird kein zweites Event angelegt, sondern die Quelle am vorhandenen Event vermerkt ("Auch bei: …" auf der Eventkarte). Bei 60 bis 90 % wird das Event gespeichert und im Admin als "Mögliches Duplikat von …" markiert (Filter "Nur mögliche Duplikate"). Die Schwellen stehen in `server/src/db/duplicates.js`. Events derselben Quelle werden dabei nicht verglichen, damit mehrere Termine einer Quelle am selben Tag erhalten bleiben. Bereits vorhandene Duplikate werden beim ersten Start nur markiert, nichts wird gelöscht.
  - **Aufräumen im Admin** (Spec: [docs/specs/2026-11-03-event-zusammenfuehren.md](docs/specs/2026-11-03-event-zusammenfuehren.md)): Bei markierten Events gibt es **Zusammenführen** (das Event wird abgelehnt, seine Quelle samt Link als "Auch bei" am Original vermerkt) und **Kein Duplikat** (entfernt die Markierung). Beides auch als Sammelaktion über die Auswahlleiste, am besten mit dem Filter "Nur mögliche Duplikate". Das zusammengeführte Event bleibt als "abgelehnt" gespeichert, damit der Scraper es nicht wieder anlegt. Ein freigegebenes Event wird nur in ein freigegebenes Original zusammengeführt, ein abgelehntes Original sperrt die Aktion.
- Die Link-Extraktion blockiert Anfragen an lokale/private Adressen (SSRF-Schutz).

## Jobs & Praktika

Spezifikation: [docs/specs/2026-10-04-jobs-praktika.md](docs/specs/2026-10-04-jobs-praktika.md) (v1 umgesetzt, v2–v4 Roadmap).

- **Übersicht** (`/jobs`): filterbar nach Stellenart, Abschluss, Semester, Arbeitsmodell, Bezahlung, Sprache, Branche, Ort, „Gehalt angegeben“
- **Detailseite** (`/jobs/:id`): Eckdaten, Vibe-Regler, Antworten auf Leitfragen, Empfehlungsnotiz, Kontaktkarte, Bewerben-Button (externer Link oder `mailto:`)
- **Stelle einreichen** (`/jobs/einreichen`): optional Vorbefüllung per Link (schema.org `JobPosting`), alle 7 Vibe-Regler Pflicht, Leitfragen optional (max. 280 Zeichen), Einwilligung der genannten Personen Pflicht. Landet als „pending“
- **Admin** → Reiter „Stellen“ (freigeben/ablehnen/löschen, bearbeiten, Firma zuordnen) und „Firmen“ (Name, Website, Branche, Größe)
- **Ablauf**: täglich um 3:15 Uhr werden Stellen mit abgelaufener Bewerbungsfrist bzw. ohne Frist nach `JOB_MAX_AGE_DAYS` Tagen (Standard 90) ohne Aktualisierung auf „expired“ gesetzt
- **Datenschutz** (`/datenschutz`): Kontakt für Auskunft/Löschung consulting@laurenz-polanski.de
- **Impressum** (`/impressum`): Anbieterangaben nach § 5 DDG, im Footer jeder Seite verlinkt. Die Angaben entsprechen dem Impressum auf laurenz-polanski.de und müssen bei Änderungen an beiden Stellen angepasst werden

Für ein zweites Backend parallel (z. B. mit Testdatenbank) kann der Vite-Proxy per `API_TARGET=http://localhost:4001` umgelenkt werden; die Datenbank lässt sich mit `EVENTS_DB_PATH` wählen.

## Für dich (persönliche Event-Empfehlungen)

Spezifikation: [docs/specs/2026-11-07-fuer-dich.md](docs/specs/2026-11-07-fuer-dich.md).

- Reiter **Entdecken → Für dich** (`/fuer-dich`, zugleich der Feed mit Events und Jobs; `/entdecken` leitet um): Interessenprofil aus Kategorien (interessiert / nicht interessiert), Schlagwörtern, Haupt- und Zweitstadt, Format und Zeitraum
- Das Profil liegt **nur im `localStorage`** des Browsers (`studenthub.profile`) und wird nie an den Server geschickt; der Browser lädt die normale Event-Liste und sortiert sie lokal
- Regelbasierte Punktwertung ohne KI in `client/src/lib/matching/` (Gewichte in `weights.js`), Tests in `client/test/matching-*.test.js`; ein UI-Test (`e2e/tests/fuer-dich.spec.js`) prüft, dass keine Profildaten in Anfragen landen
- Die Unternavigation (Reiter) für Events und Jobs liegt in `client/src/components/SectionTabs.jsx` und `client/src/lib/sections.js`

## Deployment

Anleitung für dauerhaft kostenloses Hosting auf einer Google-Cloud-`e2-micro`-VM
(Always-Free-Tier): siehe [deploy/DEPLOY.md](deploy/DEPLOY.md).

## Eine Scraper-Quelle einrichten

Im Admin-Bereich unter "Automatische Quellen" → "+ Neue Quelle":

1. **Item-Selector**: CSS-Selektor, der jedes einzelne Event auf der Listing-Seite trifft (z. B. `.event-item`)
2. **Titel-/Datum-/Ort-/Beschreibung-/Link-Selector**: jeweils relativ zum Item-Element
3. Datum wird versucht als ISO (`YYYY-MM-DD`) oder deutsches Format (`DD.MM.YYYY`) zu erkennen; `datetime`/`content`-Attribute werden bevorzugt, falls vorhanden

Am besten die Zielseite im Browser mit den Entwicklertools inspizieren, um die passenden Selektoren zu finden.

### Mehrere Seiten durchblättern

Zeigt eine Seite ihre Events auf mehreren Seiten, bei denen sich nur der Inhalt, nicht die Adresse ändert (z. B. Seitenzahlen oder "Weiter"), kann der Scraper durchklicken:

1. Häkchen "Seite lädt Events per JavaScript nach" setzen (Blättern braucht den Browser)
2. **Nächste-Seite-Selektor**: CSS-Selektor des "Weiter"-Knopfs, z. B. `[aria-label="Go to next page"]`
3. **Max. Seiten**: wie viele Seiten höchstens gelesen werden (1–50, Standard 1)

Der Lauf stoppt früher, wenn der Knopf fehlt oder gesperrt ist oder sich der Inhalt nach dem Klick nicht mehr ändert (letzte Seite). Ein Lauf hat ein Zeitbudget von 2 Minuten fürs Blättern. Bei Seiten, die nach Datum sortiert sind, begrenzt "Max. Seiten" praktisch den Zeitraum.

Funktioniert auch, wenn der "Weiter"-Knopf ein normaler Link ist und die ganze Seite neu lädt (z. B. WU Wien: `.md-paging__arrow--next`).

### Quellen ohne Link je Event

Öffnen sich die Details per JavaScript und gibt es keine eigene Adresse pro Event (z. B. WU Wien), den Link-Selektor leer lassen. Duplikate werden dann über Titel + Startzeit erkannt, als Event-Link dient die Listen-URL.

Beispiel Hackathon Hub: Listen-URL `https://hackathonhub.eu/events`, Item `a.block.group`, Nächste-Seite-Selektor `[aria-label="Go to next page"]`, Max. Seiten `50` liest alle rund 400 Events (34 Seiten, ca. 45 Sekunden).

## Materialien hinzufügen

Der Reiter **Materialien** (`/materialien`) braucht kein Backend. Spezifikationen: [v1](docs/specs/2026-11-02-materialien.md), [Formate](docs/specs/2026-11-02-materialien-formate.md), [Detailseite](docs/specs/2026-11-03-materialien-detailseite.md). Die Übersicht filtert nach **Thema** (`category`) und **Format** (`type`), jedes Material hat eine eigene Seite unter `/materialien/<id>`.

1. Datei (außer bei Links) in `client/public/materialien/` ablegen. Der Dateiname ist zugleich der Download-Name, also einen sprechenden wählen (z. B. `cv-optimierung-prompt.md`).
2. In `client/src/data/materials.json` unter `items` einen Eintrag ergänzen. Immer nötig: `id` (eindeutig, nur `a-z`, `0-9`, `-`), `title`, `description` (ein Satz für die Karte, höchstens 140 Zeichen), `outcome` (Liste, 1–4 Kurzsätze: Was es bringt), `useWhen` (Liste, 1–4 Kurzsätze: Wann nutzen), `category` (aus `categories`), `type`. Optional: `steps` (Liste, 1–8 Kurzsätze: So geht's). Jeder Listeneintrag hat höchstens 160 Zeichen. Je Format zusätzlich:

| `type` | Zusätzlich | Datei |
|---|---|---|
| `prompt` | `file` | `.md`, wird aufklappbar angezeigt, mit Kopieren-Button |
| `text` | `file` | `.md`, wird formatiert angezeigt (Überschriften, Listen, Fettdruck, Links). Rohes HTML und Bilder im Markdown werden nicht ausgeführt bzw. geladen. |
| `datei` | `file` | `pdf`, `docx`, `doc`, `xlsx`, `pptx`, `txt`, `csv`, `zip` |
| `bild` | `file`, `alt` (Alt-Text) | `png`, `jpg`, `jpeg`, `webp`, höchstens 800 KB |
| `link` | `url` (muss mit `https://` beginnen) | keine Datei |

3. `cd server && npm test` prüft Pflichtfelder, Dateiendungen, Bildgröße, Links und dass jede Datei existiert; `cd client && npm test` prüft die Markdown-Aufbereitung.
4. Committen und nach `main` pushen, der Auto-Deploy liefert die Seite aus.

## Besucherstatistik

Einfache Zählung ohne Cookies und ohne IP-Speicherung (Spec `docs/specs/2026-11-03-site-analytics.md`).

- Das Frontend meldet pro Seitenwechsel `POST /api/stats/view` und, solange die Seite sichtbar ist, alle 15 Sekunden `POST /api/stats/ping`. `Do Not Track`/`Global Privacy Control` schalten die Messung ab, ebenso Bots und `/admin`.
- Der Server speichert nur Tag, Seitenmuster (z. B. `/materialien/:id`) und einen Tageshash (Salz nur im Arbeitsspeicher, täglich neu). Einzelaufrufe werden täglich um 3:30 Uhr nach 2 Tagen zu Tageswerten (`stats_daily`) verdichtet, Tageswerte nach 395 Tagen gelöscht.
- Auswertung im Admin-Bereich unter „Statistik“ (7, 30, 90 Tage). „Besucher“ ist die Summe der Tagesbesucher.
- Hinter nginx gilt `trust proxy` für `127.0.0.1`, damit die echte IP aus `X-Forwarded-For` für den Tageshash genutzt wird.

Das Admin-Dashboard (Reiter "Statistik") zeigt Besucher heute und gestern, Ø Besucher pro Tag mit Vergleich zur Vorperiode, Spitzentag, Aufrufe pro Besucher, ein Diagramm mit Zahlenwerten pro Tag (7, 30, 90 Tage, 12 Monate oder eigener Zeitraum), Seitengruppen, Wochentagsmuster und einen CSV-Export (`GET /api/admin/stats.csv`). Der laufende Tag ist als "läuft noch" markiert und fließt nicht in Durchschnitte ein. Es gibt bewusst keinen echten "Besucher im Zeitraum"-Wert, weil die Tageskennung täglich wechselt.

Zusätzlich (Phase 2, Schema v8): Verteilung der Verweildauer (unter 10 s, 10 bis 60 s, 1 bis 5 min, über 5 min), Anteil der Besucher mit nur einem Aufruf (Näherung der Absprungrate), Aufrufe nach Tageszeit (Europe/Berlin) und grobe Gerätekategorie (Handy, Tablet, Desktop, Sonstige). Gespeichert werden dafür nur Zähler; die Browserkennung wird beim Eintreffen in eine Kategorie übersetzt und nie abgelegt. Die Werte gibt es erst ab dem Tag des Updates, davor zeigt das Dashboard "Daten erst ab …" statt Nullen.


## Tests und Pipeline

- `server`: `npm test` (Unit- und API-Tests), `npm run lint`
- `client`: `npm test`, `npm run lint`, `npm run build`
- `e2e`: Browser-Tests mit Playwright (Chromium, Handy 375 px und Desktop 1280 px). Sie starten ein Testbackend mit temporärer Datenbank und absichtlich extremen Texten (200 Zeichen ohne Leerzeichen, 300 Zeichen lange URL) und prüfen, dass nichts über den Rand läuft und keine Konsolenfehler auftreten.

```bash
cd e2e
npm ci
npx playwright install chromium   # einmalig
npm test
```

Bei einem Fehlschlag im CI lädt der Job Screenshots und Trace als Artefakt "ui-test-ergebnisse" hoch.

**Deploy:** Der Workflow "Deploy" startet automatisch, sobald der CI-Lauf eines Pushs auf `main` erfolgreich war (er erscheint unter *Actions*, nicht am PR). Danach prüft er `https://student.laurenz-polanski.de/api/health` und die Startseite; ohne Antwort wird der Lauf rot. Manuell geht es über *Actions → Deploy → Run workflow* (ohne CI-Bedingung). Dependabot schlägt monatlich gebündelte Updates für npm und GitHub Actions vor.

## Kartenansicht

Unten links auf der Event-Übersicht wechselt "Karte" in eine vollflächige Kartenansicht (`/?ansicht=karte`) mit schwebenden Glas-Elementen: Suche und Filter oben links, Zoom und Ausschnitt oben rechts, Städteliste und Events als Seitenpanel (Desktop) bzw. Schublade mit drei Rastpunkten (Handy). Nahe Städte werden zu Clustern zusammengefasst, ein Klick auf eine Stadt zoomt hinein. Die Seite scrollt in dieser Ansicht nicht. Die Karte kommt von OpenStreetMap und wird **erst nach Klick auf "Karte laden"** geladen (Einwilligung, optional gemerkt in `localStorage`; Widerruf über "Karte wieder ausblenden" am Ende der Städteliste). Die Städteliste funktioniert auch ohne Karte. Die Orte werden im Browser über die Tabelle in `client/src/lib/geo/cities.js` zugeordnet. Erscheint eine Stadt unter "ohne zuordenbaren Ort", dort eine Zeile ergänzen: `['Name', Breite, Länge, 'weitere Schreibweise']`.

Die Kacheln stammen vom spendenfinanzierten Server `tile.openstreetmap.org`; dessen [Nutzungsregeln](https://operations.osmfoundation.org/policies/tiles/) (Quellenangabe, Referrer, kein Vorabladen) gelten. Bei stark wachsender Nutzung braucht es einen anderen Kachelanbieter.

## Kalender-Export

Jede Eventkarte hat "In Kalender" und lädt eine `.ics`-Datei (iCalendar), die im Browser erzeugt wird, ohne Anfrage an einen Server (`client/src/lib/ics.js`). Events ohne Uhrzeit (00:00) werden Ganztagstermine, Events mit Uhrzeit bekommen Ortszeit ohne Zeitzone und ohne Enddatum 2 Stunden Dauer. Die Kennung (`UID`) ist je Event stabil, ein erneuter Import verdoppelt den Termin nicht.

## Merkliste

Der Stern bei einem Event merkt es; die Seite `/merkliste` (Reiter "Merkliste (n)" bei den Events) zeigt alle gemerkten Events nach Datum, mit "Alle in Kalender" und "Alle entfernen". Die Liste liegt nur im `localStorage` (`studenthub.saved`), gespeichert werden Event-Nummer und ein kleiner Auszug (`client/src/lib/saved.js`). Höchstens 200 Einträge, vergangene Events verschwinden 14 Tage nach dem Ende. Änderungen erscheinen sofort auch in anderen Tabs. Bei gesperrtem Speicher gilt die Liste nur bis zum Schließen der Seite, ein Hinweis erklärt das.

## Sicherheit

Gemeinsame Bausteine (Spec `docs/specs/2026-12-07-security-haertung.md`):

- **Link auslesen** (`server/src/net/safeFetch.js`): nur http(s) auf Port 80/443, ohne Zugangsdaten; die Adresse wird in derselben Namensauflösung geprüft, mit der verbunden wird (kein DNS-Rebinding); private, lokale, reservierte und in IPv6 verpackte IPv4-Adressen sind gesperrt; Weiterleitungen werden einzeln neu geprüft (höchstens 3); 10 s, 2 MB, nur HTML.
- **Begrenzungen** (`server/src/middleware/rateLimit.js`, im Arbeitsspeicher, je IP): Link auslesen 10/Minute, Bild-Texterkennung 5/Minute (höchstens 2 gleichzeitig, 5 MB, 25 Megapixel, Typ an den Bytes erkannt), Einreichungen 10/Stunde, gesamte API 300/Minute, Admin-Anmeldung 10 Fehlversuche in 15 Minuten. Bei 200 offenen Einreichungen nehmen die Formulare nichts mehr an. Mit `RATE_LIMIT=off` sind die Begrenzer aus (nur Tests und UI-Tests).
- **Eingaben:** Feldlängen bei Einreichungen, URLs nur als http(s) (`server/src/lib/url.js`), im Client zusätzlich `lib/safeUrl.js`. `node server/scripts/check-urls.js` listet vorhandene Einträge mit unzulässiger URL (nur lesen).
- **Header:** API-Header in `middleware/securityHeaders.js`, kein CORS ohne `CORS_ORIGINS`. Content-Security-Policy als Meta-Tag im Build (`client/vite.config.js`), strengere Header in `deploy/nginx.conf` (Übernahme: `deploy/DEPLOY.md`, Abschnitt 9). Die UI-Tests prüfen die Richtlinie gegen den gebauten Stand.
- **Admin:** Zugangsdaten sind Pflicht, Vergleich zeitkonstant, Antworten `no-store`.

## Konten (in Arbeit, standardmäßig aus)

Spezifikation: [docs/specs/2026-12-08-konten.md](docs/specs/2026-12-08-konten.md) (mit Bedrohungsmodell). Mit `AUTH_ENABLED=true` (und vollständiger Konfiguration, sonst startet der Server nicht) gibt es unter `/api/auth` Registrierung mit Zugangscode, Anmeldung ohne Passwort per Einmal-Code aus der E-Mail, Sitzungen als `HttpOnly`-Cookie sowie unter `/api/me/data/:kind` die Synchronisation von Merkliste und Profil. Zugangscodes und Konten verwaltet der Admin unter `/api/admin/access/…`. Nutzerdaten liegen in der SQLite-Datenbank, die E-Mail-Adresse **verschlüsselt** (`DATA_KEY`); Codes und Sitzungen nur als Hash. Ohne Konto bleibt alles wie bisher: Profil und Merkliste verlassen den Browser nicht. Einrichtung: `deploy/DEPLOY.md`, Abschnitt 10; Datenschutz-Unterlagen: `docs/verarbeitungsverzeichnis.md`, `docs/datenpanne.md`.

## Navigation

Kopfzeile mit **Entdecken** (Für dich, Events, Jobs, Materialien, Einreichen) und **Ich** (Profil, Merkliste, mit Konto Zusagen, Statistik, Konto); Admin im Footer. Spec: [docs/specs/2026-12-14-navigation.md](docs/specs/2026-12-14-navigation.md). Alte Adressen bleiben gültig.

## Teilnahme, XP und Statistik (Vision Stufe C, nur mit Konto)

Spezifikation: [docs/specs/2026-12-14-teilnahme-xp.md](docs/specs/2026-12-14-teilnahme-xp.md). Auf jeder Eventkarte gibt es mit Konto „Ich gehe hin“ (0 XP) und „War dabei“ (10 XP, mit Textnachweis 15 XP, erst ab dem Eventtag). XP, Level und Statistik (`/statistik`) rechnet allein der Server (`server/src/xp/`); Teilnahmen stehen unter `/zusagen`. Ein Ziel-Schritt kann mit einem Event verknüpft werden, „war dabei“ hakt ihn ab. Ohne Konto bleibt alles wie bisher.

## Sichtbarkeit und öffentliches Profil (Vision Stufe E, nur mit Konto)

Spezifikation: [docs/specs/2026-12-14-sichtbarkeit.md](docs/specs/2026-12-14-sichtbarkeit.md). Privat ist Standard: Nach der Anmeldung wird einmal gefragt, unter „Ich → Sichtbarkeit“ legt ein Mitglied ein eigenes, schlankes Profil an und gibt Profil, Teilnahmen und Rangliste getrennt frei. An Eventkarten zeigt „Wer ist dabei?“ freigegebene Mitglieder, Mitteilnehmer können Teilnahmen bestätigen (XP). Melden, Blockieren und der Admin-Reiter „Meldungen“ schützen vor Missbrauch. Schwellwertanalyse: [docs/dsfa-schwellwert.md](docs/dsfa-schwellwert.md).

## Vernetzen und Rangliste (Vision Stufe F, nur mit Konto)

Spezifikation: [docs/specs/2026-12-14-vernetzen-rangliste.md](docs/specs/2026-12-14-vernetzen-rangliste.md). Der Bereich „Netzwerk“ erscheint nur mit Konto: Kontakte (Anfragen, bestätigen, trennen; +5 XP je Seite) und eine freiwillige Rangliste (Woche/Gesamt, alle/Gruppe, Top 50, eigenen Rang sieht nur man selbst).

## Projekte und Empfehlungen (Vision Stufe G, nur mit Konto)

Spezifikation: [docs/specs/2026-12-14-projekte-empfehlungen.md](docs/specs/2026-12-14-projekte-empfehlungen.md). Unter „Netzwerk → Projekte“ posten Mitglieder mit freigegebenem Profil Projekte, andere bewerben sich, der Inhaber nimmt auf. Ein Abschluss zählt (30 XP, Profil-Eintrag) erst, wenn mindestens zwei Beteiligte ihn bestätigen. Empfehlungen gibt es nur zwischen bestätigten Beteiligten und sie erscheinen erst nach Freigabe durch die empfohlene Person.

## Job-Passung (Vision Stufe H)

Spezifikation: [docs/specs/2026-12-14-job-passung.md](docs/specs/2026-12-14-job-passung.md). Stellen werden im Browser nach dem eigenen Profil sortiert (Stellenart, Fähigkeiten, Ort, Abschluss, Sprache) mit Begründung; mit Konto kommt ein gedeckelter Aufschlag für belegte Erfahrung (abgeschlossene Projekte, Empfehlungen) dazu.

## Geschützte Ressourcen (Vision Stufe I, nur mit Konto)

Spezifikation: [docs/specs/2026-12-14-geschuetzte-ressourcen.md](docs/specs/2026-12-14-geschuetzte-ressourcen.md). Unter „Entdecken → Materialien“ (Abschnitt „Mit Punkten freischalten“) schalten Mitglieder Inhalte mit Punkten (verdiente XP minus Ausgaben) frei; das Level sinkt dadurch nie. Neue Ressourcen legt der Betreiber in `server/protected/` ab und trägt sie in `server/protected/resources.json` ein (`id`, `title`, `description`, `cost`, `type`: `datei` mit `file` oder `link` mit `https`-URL). Der Ordner wird nie öffentlich ausgeliefert.

## Arbeitsstil-Check

Auf "Für dich" startet "Check starten" (`/fuer-dich/check`) neun kurze Fragen zu Vorlieben bei Events. Daraus entstehen drei Achsen (Rahmen, Austausch, Tempo), einer von acht Typen (Dealmaker, Netzwerker, Case-Junkie, Strategie-Nerd, Pitch-Pirat, Kaffee-Connector, Techie, Tüftler) und ein Vorschlag fürs Profil, den man vor dem Übernehmen abwählen kann. Bestehende Profile werden zusammengeführt (Standard) oder ersetzt. Alles läuft im Browser: Die Antworten werden nicht gespeichert, im Profil (`localStorage`) bleiben nur Typ, Achsenwerte und die übernommenen Vorschläge. Es ist ein Vorlieben-Check, kein Persönlichkeitstest.

Fragen, Punkte und Typtexte stehen als feste Tabellen in `client/src/lib/check/` (`questions.js`, `types.js`); `scoring.js` und `merge.js` sind reine Funktionen mit Tests, die alle rund 10.000 Antwortkombinationen durchrechnen.

