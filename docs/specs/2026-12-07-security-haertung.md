# Spec: Sicherheitshärtung (Audit-Befunde F1 bis F5)

- **Status:** In Review (alle Teile umgesetzt und live geprüft)
- **Version:** 1
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-07
- **Approved:** 2026-12-07
- **Grundlage:** Sicherheits-Audit vom 07.12.2026 (Commit ad550e8), Bericht unter `~/security-audit-skill/EventAggregator/run-1/REPORT.md`
- **Voraussetzung für:** Konten und Social-Funktionen (eigene Spec danach)

## 1. Problem

Das Audit fand fünf Schwachstellen im bestehenden Code (alle aus dem Quelltext belegt, nicht live getestet):

| Nr. | Stufe | Kurzfassung |
|---|---|---|
| F1 | mittel | SSRF-Schutz beim "Link auslesen" ist umgehbar (ungeprüfte Weiterleitungen, DNS-Rebinding, Lücken in der Adresssperre) |
| F2 | mittel | Anonyme Endpunkte ohne Rate-Limit, ohne Zeit- und Größenlimit (Texterkennung, Link-Abruf, Einreichungen); keine Feldlängen |
| F3 | niedrig | Keine Sicherheits-Header (CSP u. a.), `cors()` offen, Admin-Antworten cachebar |
| F4 | niedrig | Admin-Login: Fallback `admin`/`changeme`, nicht zeitkonstant, kein Schutz gegen Raten |
| F5 | niedrig | URLs aus Einreichungen, Scraper und Firmen werden serverseitig nicht auf `http(s)` geprüft |

## 2. Ziel

Jede der fünf Lücken ist geschlossen und durch automatische Tests abgesichert, ohne dass sich für normale Besucher etwas ändert. Danach steht ein Fundament (Rate-Limit, sichere Abrufe, Header, Eingabeprüfung), auf dem Konten aufbauen können.

## 3. Scope

**F1: Sicherer Abruf fremder Seiten** (`server/src/net/safeFetch.js`, neu; genutzt von `extractFromUrl.js` für Events und Jobs)
- Nur `http:`/`https:`, keine Zugangsdaten in der Adresse (`user:pass@`), nur die Ports 80 und 443
- **Adressprüfung beim Verbinden:** Die Prüfung der aufgelösten Adresse geschieht in derselben Auflösung, mit der verbunden wird (Schutz gegen DNS-Rebinding), nicht in einem getrennten Vorab-Lookup
- **Vollständige Sperrliste:** `0.0.0.0/8`, `10/8`, `100.64/10`, `127/8`, `169.254/16`, `172.16/12`, `192.0.0/24`, `192.168/16`, `198.18/15`, Multicast und reservierte Bereiche ab `224/4`; IPv6 `::`, `::1`, `fc00::/7`, `fe80::/10`, `ff00::/8`, `2001:db8::/32`; eingebettete IPv4 in `::ffff:0:0/96` (IPv4-in-IPv6) und `64:ff9b::/96` (NAT64) werden als IPv4 geprüft
- **Weiterleitungen manuell**, höchstens 3, jedes Ziel durchläuft dieselbe Prüfung
- **Zeitlimit 10 s** insgesamt, **Größenlimit 2 MB** (Abbruch beim Lesen), nur `text/html`/`application/xhtml+xml` (und `application/ld+json`), `Accept-Encoding: identity` (keine Entpackungsbomben)
- **Einheitliche Fehler:** gesperrte Ziele melden nur "Diese Adresse ist nicht erlaubt"; keine Unterscheidung nach Port oder interner Antwort
- Nicht im Scope: der Admin-Scraper (`runSource.js`, Quellen vom Admin definiert, teils Playwright), siehe Non-Goals

**F2: Begrenzen und prüfen** (`server/src/middleware/rateLimit.js`, neu, kleiner Zähler im Arbeitsspeicher ohne neue Abhängigkeit; Schlüssel `req.ip`, das hinter nginx die echte Adresse ist)
- Limits je IP: `extract-link` (Events und Jobs) **10 pro Minute**; `extract-image` **5 pro Minute**; Einreichung von Events und Stellen **10 pro Stunde**; **allgemeines Netz** `/api` **300 pro Minute**; bei Überschreitung `429` mit `Retry-After`
- **Texterkennung:** höchstens 2 gleichzeitige Läufe (weitere bekommen `429`), Zeitlimit 30 s (danach Worker neu starten), Bild höchstens 5 MB, **Dateityp an den ersten Bytes erkannt** (PNG, JPEG, WebP; nicht am Mimetype des Absenders), Größe aus dem Dateikopf höchstens 25 Megapixel
- **Feldlängen bei Einreichung** (Events und Stellen, 400 mit Feldname): Titel 200, Beschreibung 5000, Ort 200, URL 2000, Tags höchstens 10 mit je 40 Zeichen, Name 100; Stellen analog; JSON-Body höchstens 100 kB bleibt
- **Schutz der Moderationsliste:** Sind bereits 200 Einreichungen offen (`pending`), antworten die Einreichungsendpunkte mit `503` und freundlichem Hinweis
- nginx-Beispiel (`deploy/nginx.conf`) bekommt `limit_req` für `/api/` als zweite Schicht

**F3: Header und CORS**
- **API** (`server/src/middleware/securityHeaders.js`, neu): `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`; für `/api/admin` zusätzlich `Cache-Control: no-store`
- **CORS:** Standard ist gleicher Ursprung (kein `cors()`); erlaubt nur, wenn `CORS_ORIGINS` (Liste) gesetzt ist. Die Seite spricht die API über denselben Ursprung an (nginx bzw. Vite-Proxy), daher ändert sich für Besucher nichts
- **Seite** (HTML liefert nginx): `Content-Security-Policy` als `<meta>`-Tag in `client/index.html`, damit es über die bestehende Pipeline ausgerollt wird: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.tile.openstreetmap.org; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'` (genaue Liste wird in T4 gegen alle Seiten geprüft, `style-src 'unsafe-inline'` wegen React-Stilattributen und Leaflet)
- **nginx** (`deploy/nginx.conf`, einmal von Ihnen live zu übernehmen, siehe Rollout): `Strict-Transport-Security` (1 Jahr), `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (Kamera, Mikrofon, Standort aus), und `Content-Security-Policy` einschließlich `frame-ancestors 'none'` (das geht nicht per Meta-Tag)

**F4: Admin-Anmeldung**
- **Start verweigern** (in `index.js`, nicht in `app.js`, damit Tests unberührt bleiben), wenn `ADMIN_PASSWORD` fehlt oder `changeme` ist, oder `ADMIN_USER` fehlt; Passwort unter 12 Zeichen nur als Warnung im Log
- **Zeitkonstanter Vergleich** (`crypto.timingSafeEqual` über feste SHA-256-Werte beider Seiten)
- **Sperre nach Fehlversuchen:** 10 falsche Anmeldungen je IP in 15 Minuten, danach `429` für den Rest des Fensters (richtige Anmeldung zählt nicht und wird nicht blockiert, solange das Limit nicht erreicht ist)
- Zugangsdaten bleiben in `sessionStorage` (Seite ohne Server-Sitzung). Eine Umstellung auf Sitzungs-Cookies gehört in die Konten-Spec

**F5: URLs serverseitig prüfen** (`server/src/lib/url.js`, neu)
- `normalizeHttpUrl(value)` lässt nur `http(s)` ohne Zugangsdaten und bis 2000 Zeichen durch, sonst `null`
- Angewendet bei: Event-Einreichung (400 bei ungültiger URL), Admin-Bearbeitung von Events, Firmen-`website`, Scraper-Links (`resolveUrl` verwirft andere Schemata), Stellen-`apply_url` (nutzt dieselbe Funktion)
- **Client:** `EventCard`, `JobDetail`, `CompaniesAdmin` setzen `href` nur nach `isSafeHref` (zweite Schicht)
- **Bestandsdaten:** Ein Skript `server/scripts/check-urls.js` listet vorhandene Einträge mit ungültiger URL (nur lesen); bereinigt wird nach Ihrer Prüfung per Admin

## 4. Non-Goals

- Kein Umbau auf Sitzungs-Cookies, Mehrfaktor oder Konten (kommt mit der Konten-Spec)
- Admin-Scraper (`runSource.js`, Playwright): Quellen sind vom Admin gesetzt, aber ungeprüfte Weiterleitungen dort bleiben ein offener Punkt für eine spätere Härtung
- Keine Web Application Firewall, kein Fail2ban, keine Änderung an SSH oder Firewall (liegt auf der VM, siehe Rollout)
- Keine Abhängigkeits-Updates (Dependabot-PRs laufen getrennt), kein Pinnen der GitHub-Actions auf Commit-Hashes (Angebot: eigener kleiner PR)

## 5. Annahmen

- Hinter nginx liefert Express über `trust proxy loopback` die echte Client-Adresse in `req.ip` (bereits für die Statistik so genutzt und im Audit geprüft)
- Der Zähler im Arbeitsspeicher geht beim Neustart verloren. Das ist für diese Limits in Ordnung (kein Konto, keine Abrechnung); mit mehreren Servern würde man ihn auslagern, hier läuft ein Prozess
- Die Seite lädt ausschließlich eigene Dateien plus OpenStreetMap-Kacheln nach Einwilligung (Prüfung in T4)

## 6. Akzeptanzkriterien

- AC-1 (F1): Eine Weiterleitung von einer öffentlichen Adresse auf `127.0.0.1`, `10.x`, `169.254.x`, `::1` oder `::ffff:127.0.0.1` wird mit "Diese Adresse ist nicht erlaubt" abgelehnt, ebenso eine Adresse mit Zugangsdaten oder einem anderen Port als 80/443
- AC-2 (F1): Löst ein Name zwischen Prüfung und Verbindung auf eine interne Adresse auf (Rebinding), wird nicht verbunden (Test mit eingeschleuster Auflösung)
- AC-3 (F1): Antworten über 2 MB, langsamer als 10 s oder mit anderem Inhaltstyp brechen ab und liefern eine verständliche Meldung; höchstens 3 Weiterleitungen
- AC-4 (F2): Die elfte `extract-link`-Anfrage einer IP innerhalb einer Minute bekommt `429` mit `Retry-After`; andere IPs sind nicht betroffen
- AC-5 (F2): Texterkennung lehnt Dateien ab, die nur per Mimetype wie ein Bild aussehen, sowie Bilder über 5 MB oder 25 Megapixel; ein drittes gleichzeitiges Bild bekommt `429`; ein normales Foto funktioniert weiter
- AC-6 (F2): Überlange Felder liefern `400` mit Feldnamen; bei 200 offenen Einreichungen antworten die Einreichungsendpunkte mit `503`
- AC-7 (F3): Alle API-Antworten tragen `nosniff` und `Referrer-Policy`; Admin-Antworten `no-store`; ohne `CORS_ORIGINS` gibt es keinen `Access-Control-Allow-Origin`
- AC-8 (F3): Die Seite läuft mit der CSP ohne Verstöße auf allen Hauptseiten (Liste, Karte nach Einwilligung, Für dich, Check, Merkliste, Jobs, Materialien, Admin); die Playwright-Läufe schlagen bei einem CSP-Verstoß in der Konsole fehl
- AC-9 (F4): Der Server startet nicht ohne `ADMIN_USER`/`ADMIN_PASSWORD` oder mit `changeme` und nennt den Grund im Log; die Tests (die `app.js` direkt nutzen) bleiben unberührt
- AC-10 (F4): Nach 10 falschen Anmeldungen einer IP in 15 Minuten kommt `429`; andere IPs und spätere Fenster sind nicht betroffen; richtige Zugangsdaten funktionieren unterhalb der Sperre
- AC-11 (F5): `javascript:`, `data:`, `file:` und URLs mit Zugangsdaten werden bei Event-Einreichung mit `400`, bei Scraper-Links und Firmenwebsite durch Verwerfen abgewiesen; gültige `http(s)`-Links bleiben unverändert
- AC-12 (F5): Der Client rendert keinen Link mit einem anderen Schema als `http(s)`
- AC-13 (alle): Bestehende Tests und Playwright-Läufe bleiben grün; keine Änderung am Verhalten für normale Besucher (Veranstaltungen anzeigen, Link auslesen, Einreichen)

## 7. Design

```
Anfrage -> securityHeaders -> rateLimit(Gruppe) -> Route -> safeFetch (nur Link auslesen)
                                                  \-> OCR: Magic-Bytes -> Pixel-Limit -> Nebenläufigkeit 2 -> Zeitlimit
admin: adminAuth = timingSafeEqual + Fehlversuchszähler (429)
```

- `server/src/net/safeFetch.js`: `safeFetchHtml(url, {lookup, isPublicAddress, maxBytes, timeoutMs, maxRedirects})` auf Basis von `node:http`/`node:https` mit eigenem `lookup`, der jede aufgelöste Adresse prüft. Adressklassifikation über `net.BlockList` (Bereichsliste oben), IPv4-in-IPv6 wird vor der Prüfung entpackt. Auflösung und Prüfung lassen sich in Tests einschleusen
- `server/src/middleware/rateLimit.js`: `createLimiter({windowMs, max, key})`, festes Fenster, Aufräumen abgelaufener Schlüssel, `Retry-After`; zusätzlich `createConcurrencyGate(n)`
- `server/src/middleware/securityHeaders.js`, `server/src/lib/url.js`, `server/src/net/imageGuard.js` (Magic-Bytes, Abmessungen aus PNG/JPEG/WebP-Kopf)
- `adminAuth.js`: Vergleich und Fehlversuchszähler; Start-Prüfung in `index.js` über `server/src/config/assertAdminConfig.js`
- Tests: `safeFetch.test.js` (Adresstabelle, Weiterleitungen, Rebinding, Größe, Zeit), `rateLimit.test.js`, `admin-auth.test.js`, `url.test.js`, `upload-guard.test.js`, Playwright-Zusatz für CSP-Verstöße

## 8. Aufgaben

- [x] T1: `safeFetch` mit Adresssperre, Rebinding-Schutz, Weiterleitungen, Limits; Umbau von `extractFromUrl` (AC-1 bis AC-3)
- [x] T2: `rateLimit` und `imageGuard`, Limits an den Routen, Feldlängen, Moderationsliste-Obergrenze (AC-4 bis AC-6)
- [x] T3: `securityHeaders`, CORS nur auf Wunsch, `no-store` für Admin (AC-7)
- [x] T4: CSP als Meta-Tag, Prüfung auf allen Hauptseiten, Playwright schlägt bei CSP-Verstoß fehl (AC-8)
- [x] T5: `adminAuth` zeitkonstant mit Sperre, Start-Prüfung (AC-9, AC-10)
- [x] T6: `normalizeHttpUrl` an allen Eingängen, Client-Absicherung, Prüfskript für Bestandsdaten (AC-11, AC-12)
- [x] T7: `deploy/nginx.conf` und `DEPLOY.md` aktualisieren (Header, `limit_req`, HSTS), README
- [x] T8: Nach dem Deploy live prüfen (Header, Limits, Link auslesen, Admin-Login, Karte)

## 9. Testplan

| Aufgabe | Prüfung |
|---|---|
| T1 | Node-Tests mit eingeschleuster Auflösung und lokalen Test-Servern; Adresstabelle |
| T2 | Node-Tests je Route (429, 400, 503), Dateien mit falscher Endung und Größe |
| T3 | Node-Test über die Express-App (Header je Pfad) |
| T4 | Playwright auf 375 und 1280 px über alle Hauptseiten, Fehler bei CSP-Verstoß |
| T5 | Node-Tests (zeitkonstant, Sperre, Start-Prüfung als eigener Prozess mit leerer Umgebung) |
| T6 | Node-Tests für `normalizeHttpUrl`, Playwright für Links |
| T7 | nginx-Syntaxprüfung (`nginx -t`) laut `DEPLOY.md` |
| T8 | live: `curl -I` für Header, Karte laden, Admin-Login, Link auslesen mit Test-URL |

## 10. Rollout (wichtig)

1. **Vor dem Merge von T5:** In `/opt/eventaggregator/server/.env` müssen `ADMIN_USER` und `ADMIN_PASSWORD` (nicht `changeme`) gesetzt sein, sonst startet der Server nach dem Deploy nicht und die Seite ist offline. Die Prüfung auf dem Server (ohne das Passwort anzuzeigen): `sudo grep -c '^ADMIN_PASSWORD=.\+' /opt/eventaggregator/server/.env` muss `1` ausgeben. Bleibt der Start doch aus, antwortet `update.sh` nach dem Healthcheck mit Fehler, und die Rückkehr ist `git revert` des Merge-Commits plus erneuter Deploy
2. Der Header-Teil von nginx (T7) liegt nur im Repo. Er greift erst, wenn Sie die Datei auf der VM übernehmen und nginx neu laden (Befehle in `DEPLOY.md`). Ich schreibe die genauen Schritte dort hinein
3. Schreibe ich die CSP zuerst nur als Meta-Tag, ist sie sofort mit dem Deploy aktiv und über die Pipeline rückholbar

## 11. Offene Fragen für das Review

1. **Limits** wie vorgeschlagen (Link 10/min, Bild 5/min, Einreichungen 10/Stunde, allgemein 300/min, Admin 10 Fehlversuche/15 min)? Zu streng für gemeinsame Netze (Uni-WLAN, NAT hinter einer IP) wäre vor allem "Einreichungen 10/Stunde"
2. **Passwort-Länge:** Soll der Start erst ab 12 Zeichen verweigert werden statt nur zu warnen? Das wäre strenger, birgt aber das Risiko, dass ein kürzeres bestehendes Passwort den Server beim Deploy stoppt
3. **CSP-Schärfe:** `style-src 'unsafe-inline'` bleibt nötig (React und Leaflet setzen Stilattribute). Skripte sind streng `'self'`. Einverstanden?
4. **Obergrenze offener Einreichungen** (200): passend, oder lieber niedriger/höher?

## 12. Änderungsprotokoll

- v1 (2026-12-07): Erstentwurf aus dem Sicherheits-Audit (F1 bis F5).
- v1.1 (2026-12-07): Freigegeben, alle Vorschläge übernommen (Limits, Warnung statt Ablehnung bei kurzem Passwort, CSP mit `style-src 'unsafe-inline'`, 200 offene Einreichungen). T1 bis T7 umgesetzt. Abweichungen und Ergänzungen: (1) Die CSP erlaubt Kacheln von `https://tile.openstreetmap.org` (ohne Wildcard, so heißt der Host tatsächlich); der CSP-Test fand das nicht durch Zufall, sondern prüft den echten Build auf Port 5274. (2) Die Sperre zählt Aufrufe ganz ohne Zugangsdaten (Seitenaufruf) nicht als Fehlversuch, damit sich niemand durch Neuladen aussperrt. (3) Die Obergrenze zählt nur öffentlich eingereichte Events (`source = manual`) und Stellen von Mitgliedern, nicht die vom Scraper. (4) `ADMIN_USER` ist jetzt ebenfalls Pflicht (kein Fallback `admin` mehr). (5) Die API setzt zusätzlich `X-Frame-Options: DENY`. (6) Der Admin-Login las die Antwort nicht aus; mit `Cache-Control: no-store` blieb die Anfrage dadurch offen. Die Antwort wird jetzt gelesen. (7) Der CSP-Test läuft gegen den gebauten Stand, der Dev-Server setzt keine CSP.
- v1.2 (2026-12-08): T8 abgehakt. Live geprüft (Deploy über PR #39, DNS-Umstellung auf die VM nötig): Header der API und der Seite, Admin ohne Anmeldung 401 mit `no-store`, Link auslesen (normale Seite 200, lokale/private/fremde Ports abgewiesen), `javascript:`-Einreichung 400, App-Limit 429 mit `Retry-After`, CSP im Browser ohne Verstöße auf Startseite, Für dich, Merkliste, Jobs, Materialien, Datenschutz, Impressum und Arbeitsstil-Check. nginx-Header (HSTS, `frame-ancestors`, Permissions-Policy, `limit_req`) am 2026-12-08 auf der VM übernommen und von außen bestätigt. Nicht live geprüft: Karte nach Einwilligung (deckt der Pipeline-Test ab), Admin-Login mit echtem Passwort (liegt beim Betreiber), Weiterleitung auf eine interne Adresse (Pipeline-Test), das nginx-`limit_req` selbst (Syntax gültig, Schwelle nicht ausgelöst).
