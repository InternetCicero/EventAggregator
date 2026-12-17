# Spec: Netzwerk – Zielbild (Vision Stufe J, Konzept)

- **Status:** Entwurf, wartet auf Freigabe. Reines Konzept, **kein Code in diesem PR**.
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-15
- **Baut auf:** `docs/vision.md` (Schicht 2), `2026-12-14-sichtbarkeit.md`, `2026-12-14-vernetzen-rangliste.md`, `2026-12-11-profil-v2.md`, `2026-12-08-konten.md`
- **Zweck:** Beantwortet, wie Kontakte hinzukommen, wo man sie und die Rangliste sieht, was LinkedIn realistisch erlaubt, und wie der Bereich einfach bleibt. Zerlegt das Ganze in kleine Stufen, die einzeln live gehen können.

## 1. Ausgangslage (Stand `main`)

Das Netzwerk ist ein Anfang, aber noch ohne Weg nach außen:

| Vorhanden | Lücke |
|---|---|
| Bereich **Netzwerk** mit Reitern Kontakte, Projekte, Empfehlungen, Rangliste | Vier Reiter, die Rangliste ist von den Kontakten getrennt |
| Vernetzen mit gegenseitiger Bestätigung, je Paar +5 XP, Limits, Blockieren, Melden | Man findet Mitglieder **nur** über „Wer ist dabei?“ bei einem Event. Wer nicht am selben Event war, ist unerreichbar |
| Öffentliches Profil (`public_id`, Kurztext, Stadt, Ziele, Projekte, Empfehlungen) | Kein Weg, Bekannte, die nicht Mitglied sind, mitzubringen; keine bestehenden Kontakte importieren |
| Rangliste Top 50, „alle“ oder „Gruppe“ | Keine Sicht „nur meine Kontakte“ |
| CV-Import im Browser (PDF/Text/Prompt) | Kein LinkedIn-Weg; Profil muss weiter viel von Hand gepflegt werden |

Leitplanken, die weiter gelten: privat ist Standard, kein Mitgliederverzeichnis, keine Suche, keine Nachrichten, keine KI auf unserer Seite, Kern darf Netzwerk nie voraussetzen.

## 2. Antworten auf die Leitfragen (Kurzfassung)

| Frage | Antwort |
|---|---|
| Wie fügt man Kontakte hinzu? | Ein einziger Einstieg **„+ Kontakt“** in Netzwerk → Kontakte, mit drei Wegen: **Einladungslink/QR** (persönlich oder fürs Event, nur zwischen Mitgliedern), **Import** (LinkedIn-Export oder CSV/vCard, Abgleich mit Mitgliedern) und **Vorschläge** (von selbst: gleiche Events und Projekte). Dazu bleibt „Wer ist dabei?“ |
| Wo sieht man die Rangliste? | Im selben Bereich: **Netzwerk → Kontakte** bekommt einen Umschalter **Liste · Rangliste**. In der Rangliste wählt man **Kontakte · Gruppe · Alle**. Der Reiter „Rangliste“ entfällt |
| Wie Profile mit LinkedIn synchronisieren? | Realistisch **nicht als Dauer-Sync**. Drei Stufen: (1) Datenexport-Upload (`Profile`, `Positions`, `Education`, `Skills`, `Connections`), im Browser ausgewertet, sofort möglich; (2) „Mit LinkedIn anmelden“ nur für Identität (Name, verifizierte E-Mail); (3) Member Data Portability API als Prüfpunkt für die EU. Details in Abschnitt 6 |
| Wie bleibt es clean, ohne viele Buttons? | Eine Handlung pro Ort, Rest automatisch (Abschnitt 4) |
| Wo sieht man seine Kontakte, was davon? | Netzwerk → Kontakte → Liste; Detailseite je Kontakt (Abschnitt 5) |

## 3. Funktionen und das Problem, das jede löst

Regel aus der Anforderung: **Jede Funktion muss ein Problem lösen.** Was kein Problem löst, kommt nicht rein.

| Funktion | Problem | Wirkung für den Nutzer |
|---|---|---|
| Einladungslink/QR | „Ich habe jemanden getroffen, der auch hier ist, und will ihn ohne Suche verbinden.“ | Ein Tippen teilen, die andere Person tippt einmal zurück |
| Abgleich beim Import | „Wer von meinen 500 LinkedIn-Kontakten ist schon hier?“ | Liste „3 deiner Kontakte sind schon da“, je ein Tipp zum Anfragen |
| Vorschläge | „Ich weiß nicht, wen ich hier ansprechen soll.“ | Wenige Karten: gemeinsame Events oder Projekte, nach Passung |
| Kontakt-Liste mit Filter | „Wo ist die Person von letzter Woche?“ | Eine Liste, Filter Alle · Anfragen · Vorschläge, Suche nur in den eigenen Kontakten |
| Rangliste unter Kontakten | „Wie stehe ich im Vergleich zu denen, die ich kenne?“ | Motivation ohne Fremde einzubeziehen |
| LinkedIn-Export-Import ins Profil | „Ich will mein Profil nicht noch einmal abtippen.“ | Vorschläge zum Abhaken, wie beim CV |
| Mit LinkedIn anmelden (später) | „Noch ein Passwort, noch eine Mail bestätigen.“ | Name und verifizierte E-Mail vorbelegt |
| Notiz je Kontakt (privat, kurz) | „Woher kenne ich die Person?“ | Ein Satz, nur für mich sichtbar |
| **Event-QR** (24 Stunden, mit Herkunftsnotiz) | „Ich treffe auf dem Event 30 Leute und will nicht mit jedem einzeln Kontakt austauschen.“ | QR einmal einrichten („Karrieremesse TU, 15.12.“, gilt 24 h), jeder Scan verbindet und setzt bei beiden automatisch dieselbe Notiz |

Bewusst **nicht**: Nachrichten/Chat, Mitgliedersuche, Mitgliederverzeichnis, Feed, Kontaktanfragen per E-Mail an Fremde, Gruppen, Mini-CRM mit Pipeline.

## 4. Einfachheit: das Knopf-Budget

Regeln für den ganzen Bereich:

1. **Keine neuen Hauptbereiche und keine neuen Reiter.** Netzwerk hat danach drei Reiter statt vier: **Kontakte** (Liste · Rangliste), **Projekte**, **Empfehlungen**.
2. **Genau eine Hauptaktion je Seite.** Kontakte: **„+ Kontakt“**. Alles andere ist ein Eintrag in diesem Menü oder passiert automatisch.
3. **Automatisch statt Knopf:** Abgleich nach Import, Vorschläge, Vorbelegung des Profils, Abhaken statt Tippen, Anfrage annehmen mit einem Tipp. Einstellungen nur dort, wo eine Entscheidung wirklich beim Nutzer liegt (Sichtbarkeit).
4. **Ein Importer für alles.** Der heutige Knopf „CV einlesen“ wird zu **„Importieren“** mit Quellen CV und LinkedIn-Export. Keine zweite Import-Oberfläche.
5. **Leere Zustände erklären den nächsten Schritt**, statt Platzhalter zu zeigen.
6. **Neu in der Oberfläche insgesamt:** 1 Menü („+ Kontakt“), 1 Umschalter (Liste · Rangliste), 1 Auswahl in der Rangliste, 1 optionaler Knopf („Mit LinkedIn anmelden“). Mehr nicht.

## 5. Kontakte: was man sieht

**Liste** (Netzwerk → Kontakte): eine Liste, kein Stapel aus drei Abschnitten. Offene Anfragen stehen oben mit Zähler, ein Punkt am Menüpunkt „Netzwerk“ zeigt Neues (es gibt weiter keine E-Mail-Benachrichtigung). Filter: Alle · Anfragen · Vorschläge. Suche nur über die eigenen Kontakte, im Browser.

**Je Kontakt** (öffentliches Profil, bestehende Seite erweitert): Name, Level, Stadt, Studienfach, Arbeitstyp, Ziele, gemeinsame Events und Projekte, abgeschlossene Projekte, Empfehlungen, Wochenrang (nur wenn freigegeben). Neu: **LinkedIn-Link**, wenn das Mitglied ihn freigegeben hat, **nur für Verbundene** sichtbar (strenge Prüfung auf `linkedin.com/in/…`, sonst bleibt der Link-Filter aktiv). Der Link ist die einzige „Kontaktmöglichkeit“; wir bauen keine Nachrichten.

**Nur für mich:** kurze Notiz je Kontakt (200 Zeichen), Herkunft („beim Event X“, „per Einladung“). Die Notiz ist schon beim Vernetzen einstellbar: Beim Erzeugen eines QR-Codes (Abschnitt 7a) legt man sie einmal fest, sie wird bei jedem Scan automatisch eingetragen und bleibt danach je Kontakt änderbar.

**Nicht sichtbar für andere:** wer in meinem Adressbuch steht, mein Importstand, meine Notizen, ob ich eine Anfrage abgelehnt habe.

## 6. LinkedIn: was realistisch geht

Stand der Prüfung: 2026-12-15, nach Microsoft-Learn-Dokumentation. Einiges ließ sich ohne App-Zugang nicht abschließend klären und ist als **Prüfpunkt** markiert.

| Weg | Realistisch? | Was man bekommt | Bewertung |
|---|---|---|---|
| **Anmelden mit LinkedIn (OpenID Connect)** | Ja, Self-Serve-Produkt im Entwicklerportal | Bereiche `openid`, `profile`, `email`: Kennung (`sub`), Name, Foto, Sprache, E-Mail (optional, Verifizierungsflag). **Keine** Überschrift, keine Stationen, keine Kontakte | Nur Identität. Hilft beim Konto, nicht beim Profil |
| **Verbindungen/Profil über die normale LinkedIn-API** | Nein für uns. Die Profil- und Kontakte-Schnittstellen sind Partnerprogrammen vorbehalten | – | Nicht planen |
| **Member Data Portability API (EU/DMA)** | **Prüfpunkt.** Nach Doku nur für Mitglieder im EWR und der Schweiz. Selbstbedienung über Entwickler-App mit Zustimmung des Mitglieds, Berechtigung `r_dma_portability_self_serve`. Für Dritt-Apps gibt es eine eigene Berechtigung (`r_dma_portability_3rd_party`), bei der LinkedIn Freigabe verlangen kann | Snapshot-Abruf zu einem Zeitpunkt, dokumentiert u. a. für **PROFILE** (Vorname, Nachname, Überschrift, Zusammenfassung, Branche, Ort, Websites). Ob Stationen, Ausbildung, Fähigkeiten und **Kontakte** als Domänen enthalten sind, steht auf einer Unterseite, die wir nicht geprüft haben. Änderungsprotokoll nur 28 Tage | Kein Dauer-Sync, sondern „jetzt Stand holen“. Lohnt sich erst, wenn Freigabe und Domänen geklärt sind |
| **LinkedIn-Datenexport hochladen** | **Ja, sofort.** Mitglieder können ihre Daten selbst herunterladen (Archiv u. a. mit `Profile`, `Positions`, `Education`, `Skills`, `Connections`) | Alles, was man selbst sieht: Stationen, Ausbildung, Fähigkeiten und die eigene Kontaktliste mit Name, Firma, Position, LinkedIn-URL, selten E-Mail | **Hauptweg.** Rechtlich sauber (eigene Daten, eigene Handlung), Auswertung im Browser wie beim CV |
| **PDF „Profil speichern“** | Ja, funktioniert bereits mit dem CV-Import | Text des Profils | Zweiter Weg, kostet nichts |
| Scraping, Browser-Erweiterung, Login mit LinkedIn-Passwort, Auto-Sync der Kontakte | **Nein.** LinkedIn untersagt automatisiertes Auslesen (Hilfeseite „Prohibited software and extensions“, vom Server nicht abrufbar, daher nicht im Wortlaut geprüft). Dazu Konto-Risiko für die Nutzer | – | Ausgeschlossen |

**Konsequenz:** „Synchronisieren“ heißt bei uns **Import auf Knopfdruck mit Vorschlägen zum Abhaken**, nicht Hintergrundabgleich. Der Aufwand für Nutzer: einmal bei LinkedIn „Daten herunterladen“ anfordern (die Bereitstellung kann dauern, das ist LinkedIn-Seite), ZIP in den Importer ziehen, abhaken.

**Anleitung im Importer („So geht’s“, vier Schritte, direkt im Dialog):**

1. Bei LinkedIn am Computer anmelden (in der Handy-App gibt es die Funktion nach Quellenlage nicht) und oben auf **Ich** klicken.
2. **Einstellungen & Datenschutz** → **Datenschutz** → **Deine Daten herunterladen** (je nach Sprache auch „Kopie deiner Daten anfordern“).
3. **Nur bestimmte Daten wählen** und **Verbindungen**, **Profil**, **Stationen**, **Ausbildung** und **Fähigkeiten** ankreuzen, dann **Archiv anfordern**. Ausgewählte Daten sind meist nach wenigen Minuten fertig, das große Archiv kann bis zu 24 Stunden dauern. LinkedIn schickt den Download-Link per E-Mail, er gilt etwa 72 Stunden.
4. ZIP herunterladen und **ungeöffnet** in den Importer ziehen (oder eine einzelne CSV-Datei). Wir lesen sie im Browser, nichts wird hochgeladen. Danach Vorschläge abhaken.

Gestaltung: Die Schritte stehen als ruhige Liste neben dem Ablage-Feld, mit einem Link zu LinkedIn und dem Hinweis, dass der Fortschritt nicht verloren geht („Komm zurück, wenn die E-Mail da ist“). Wartet jemand auf die E-Mail, zeigt der Importer beim nächsten Besuch wieder Schritt 4. Der Importer erkennt die Dateien am **Inhalt der Kopfzeile** und nicht allein am Dateinamen, und weist bei fremden Dateien freundlich darauf hin. Menüwortlaut und Dateinamen ändern sich bei LinkedIn gelegentlich; die Anleitung wird deshalb vor Stufe J3 mit einem echten Export geprüft und als Text in der App gepflegt (nicht im Code verstreut).

**Herkunft und Konflikte:** Jedes Profilfeld merkt sich Quelle und Datum („aus LinkedIn, 15.12.“). Ein erneuter Import zeigt nur **Unterschiede** zum Profil. **Von Hand Geändertes wird nie überschrieben.**

**LinkedIn-URL als Schlüssel:** LinkedIn liefert beim Anmelden **keine** Profil-URL. Das Mitglied trägt die eigene URL freiwillig im Profil ein. Sie ist **nicht verifiziert** und wird nur als Suchschlüssel für den Abgleich genutzt. Missbrauch (falsche URL) bringt nichts, weil jede Verbindung von beiden Seiten bestätigt werden muss.

## 7. Import und Abgleich bestehender Kontakte

Ziel: Kontakte einlesen und mit Mitgliedern abgleichen, **ohne** dass wir eine Adressliste Fremder sammeln.

**Ablauf:**

1. Quelle wählen: LinkedIn-Export (`Connections.csv`), CSV oder vCard. Auswertung **im Browser**.
2. Browser bildet je Kontakt Schlüssel aus normalisierter **LinkedIn-URL** und, falls vorhanden, **E-Mail** (SHA-256 über die normalisierte Form).
3. Der Browser sendet **nur diese Schlüssel**, nie Namen, Firmen oder Listen. Obergrenze 2000 je Abgleich, 1 Abgleich je Stunde, 5 je Tag.
4. Der Server hasht die Schlüssel mit einem geheimen Zusatz (Pepper) erneut und vergleicht mit den Schlüsseln der Mitglieder, die **auffindbar** gestellt haben. Treffer: nur `public_id`, Anzeigename, Level. Nicht-Treffer werden **sofort verworfen, nicht gespeichert, nicht protokolliert**.
5. Ergebnis: Karte „3 deiner Kontakte sind schon hier“ mit **„Anfragen“** je Person. Alle anderen Kontakte bleiben im privaten Adressbuch (Abschnitt 8) und bleiben dort liegen. **Auf die Plattform holt man Personen weiterhin über den Zugangscode** (Abschnitt 7b), nicht über den Vernetzen-Link.

**Auffindbar:** Mitglieder entscheiden einmalig und jederzeit änderbar („Dürfen Bekannte dich über deine E-Mail-Adresse oder LinkedIn-URL finden?“). **Standard: aus**, Frage steht in der bestehenden Sichtbarkeits-Abfrage. Ohne Zustimmung gibt der Abgleich nie einen Treffer, also auch keine Auskunft, ob eine Person Mitglied ist.

**Grenzen:** Nur wer die Kontaktdaten **bereits kennt**, kann einen Treffer erzeugen (Schutz gegen Aufzählen). Die Rate-Limits verhindern Raten ganzer Adresslisten. Kein Versand von Einladungs-E-Mails durch uns (kein Spam, kein Datenschutzproblem mit Dritten).

## 7a. Einladungslink und Event-QR

Ein Menüpunkt, zwei Voreinstellungen. „+ Kontakt“ → **QR / Link** zeigt sofort einen persönlichen Code und darunter **eine** Auswahl:

| Modus | Laufzeit | Nutzungen | Typischer Fall |
|---|---|---|---|
| **Persönlich** (Standard) | 14 Tage | 1 | Einzelne Person einladen |
| **Event** | **24 Stunden** | bis 200 | Auf einem Event: jeder, der den Code scannt, wird verbunden |

**Herkunftsnotiz:** Im Event-Modus gibt es ein Feld „Notiz für alle, die du hier triffst“ (60 Zeichen, vorbelegt mit dem Event-Namen und Datum, wenn man zu dem Event zugesagt hat, z. B. „Karrieremesse TU, 15.12.“). Mit jedem Scan passiert:

1. Verbindung kommt zustande (die einladende Seite hat beim Erzeugen vorab zugestimmt, die scannende Seite tippt einmal „Vernetzen“).
2. **Beide Seiten bekommen die Notiz automatisch als private Notiz** zum neuen Kontakt. Danach ist sie je Kontakt änderbar und nur für die jeweilige Person sichtbar.
3. Die scannende Person sieht den Text **vor** dem Bestätigen („Du vernetzt dich beim Event: Karrieremesse TU, 15.12.“) und kann ihn für sich ändern. Deshalb darf die Notiz nur die Herkunft beschreiben, keine Beurteilung der Person.

**Ablauf:** Der Code ist nach 24 Stunden ungültig, die Seite „Meine Codes“ (unter „+ Kontakt“) zeigt, wie viele gescannt haben, und man kann den Code vorzeitig beenden. Ein Code kann auch ohne Event-Bezug mit eigener Notiz erzeugt werden (z. B. „Hackathon-Team“).

**Grenzen und Risiken:** Ein Event-Code ist eine **offene Einladung** an alle, die ihn sehen (auch auf einem Foto). Deshalb: nur 24 Stunden, höchstens 3 aktive Codes je Person, 200 Nutzungen, Scans zählen für die bestehenden XP-Deckel (Wochendeckel, je Paar einmalig), jede Verbindung lässt sich mit „Trennen“ entfernen, Blockieren und Melden bleiben möglich. Die scannende Seite muss bereits ein Konto und ein sichtbares Profil haben. Wer noch keins hat, sieht beim Scan nur den Hinweis „Für die Plattform brauchst du einen Zugangscode“ und kann sich nach der Registrierung erneut vernetzen, solange der Code gültig ist.

## 7b. Zugangscode und Vernetzen (entschieden)

Zwei getrennte Dinge:

| | Zugangscode | Vernetzen-Link/QR |
|---|---|---|
| Wofür | Person **auf die Plattform** holen (Konto anlegen) | Zwei Mitglieder **miteinander verbinden** |
| Wer vergibt | Laurenz (Admin), wie bisher | Jedes Mitglied für sich |
| Wirkt für | Nicht-Mitglieder | Nur Mitglieder mit Konto und sichtbarem Profil |
| Ersetzt den anderen? | Nein | Nein |

Reihenfolge für neue Leute: Zugangscode → Konto → Profil sichtbar schalten → dann vernetzen (QR, Link, Vorschlag, Event). Dadurch bleibt die Kontrolle über das Wachstum bei Laurenz, und jede Verbindung findet unter geprüften Mitgliedern statt. Die Rangliste „Gruppe“ bleibt an der Herkunft des Zugangscodes.

## 7c. Vorstellen („Intro“), Stufe J6

Problem: Die wertvollsten Kontakte entstehen über Menschen, denen man schon vertraut. Heute kann niemand zwei Bekannte zusammenbringen.

**Ablauf (ohne Chat, in drei Tipps):**

1. Auf dem Kontakt von A: **„Vorstellen“** → zweiten Kontakt C aus der eigenen Liste wählen. Es sind nur Personen wählbar, die beide mit A verbunden sind und einander nicht blockiert haben.
2. Grund aus fester Liste wählen („Gleiches Ziel“, „Gleiche Branche“, „Gleiches Event“, „Passt zu deinem Projekt“) plus optional ein Satz (140 Zeichen, gleiche Kontaktdaten- und Link-Filter wie im Profil).
3. B und C sehen je eine Karte in **Netzwerk → Kontakte → Anfragen**: „A stellt dir C vor, weil …“. Nehmen **beide** an, sind B und C verbunden (Notiz: „Vorgestellt von A“). Lehnt eine Seite ab, erfährt A nichts davon.

**XP:** Die Verbindung B–C bringt die normalen +5 XP. A bekommt +2 XP, wenn beide annehmen (Deckel 10 XP je Woche), weil Vertrauen weitergeben belohnt werden soll, aber nicht zum Farmen taugt.

**Grenzen:** höchstens 5 Vorstellungen je Woche und 2 offene je Paar, nur zwischen eigenen Verbindungen, Ablauf nach 14 Tagen, Melden und Blockieren wirken auch hier. Keine Vorstellung an Personen, die A selbst nicht sehen darf.

**Daten:** Tabelle `introductions` (`introducer_id`, `a_id`, `b_id`, `reason`, `note`, `status`, Zeitstempel, `ON DELETE CASCADE`), Routen `POST /api/me/introductions`, `POST …/:id/accept`, `POST …/:id/decline`. Zwei-Konten-Tests wie bei Verbindungen.

## 7d. Warme Wege (Stufe J7, Entscheidung 2026-12-16)

Problem: Ein Mitglied, das ich nicht kenne, aber über Kontakte erreichen könnte, sehe ich nur als Fremden mit „Vernetzen“. Lösung:
- **Einstellung „Über gemeinsame Kontakte erreichbar“** (Ich → Sichtbarkeit), Standard aus, nur mit freigegebenem Profil. Wer sie nicht einschaltet, sieht und ist nirgends über Wege sichtbar (gegenseitig, wie bei Tranzid).
- **Auf dem Profil** einer erreichbaren Person, mit der ich nicht vernetzt bin: „Gemeinsame Kontakte: Ben, Cara“ und als Hauptweg „Über Ben vorstellen lassen“ (Grund und ein Satz). „Direkt vernetzen“ bleibt der zweite Weg. Es wird nichts gespeichert, der Weg wird bei jedem Öffnen berechnet.
- **Ben** sieht die Bitte unter „Vorstellungen“ (mit beiden Profilen) und nimmt an oder lehnt ab. Bei „Ja“ läuft das Vorstellen aus J6: die bittende Person gilt schon als zugestimmt, die andere muss noch annehmen, Ben bekommt seine XP, beide die Notiz „Vorgestellt von Ben“. Bei „Nein“ erfährt niemand den Grund.
- **Grenzen:** höchstens 5 Bitten je Woche, eine offene je Person, 14 Tage Laufzeit, Blockierte und Verbundene tauchen nicht auf.

## 8. Technische Definition

### 8.1 Datenmodell (Server, SQLite wie bisher)

| Tabelle | Inhalt |
|---|---|
| `lookup_keys` | `user_id`, `kind` (`email`, `linkedin`), `key_hash` (HMAC mit Pepper aus Umgebungsvariable). Nur für Mitglieder mit „auffindbar“. `ON DELETE CASCADE` |
| `invites` | `token` (zufällig, 128 Bit, nur Hash gespeichert), `inviter_id`, `expires_at` (Persönlich 14 Tage, Event 24 Stunden), `max_uses` (1 bzw. 200), `note` (≤ 60, optional), `event_id` (optional), `ended_at`, `created_at` |
| `member_links` | `user_id`, `linkedin_url` (streng validiert), `show_to_connected` (bool) |
| `connection_notes` | `user_id`, `other_public_id`, `note` ≤ 200, `source` aus fester Liste |
| `member_visibility` | Spalte `findable` ergänzen; Spalte `leaderboard_scope`: `none` · `contacts` · `all` ersetzt das heutige Ja/Nein |

**Privates Adressbuch** (importierte Kontakte, die nicht auf der Plattform sind): bleibt **im Browser** und wird, wie Profil und Merkliste, **verschlüsselt im Konto gesichert** (bestehender Mechanismus `user_data`, `sync.js`). Der Server sieht nie Klartext, höchstens 2000 Einträge, nur Name, Firma, Position, Schlüssel, Notiz. Löschbar mit einem Tipp, Teil von Export und Konto-Löschung.

### 8.2 Schnittstellen (Entwurf)

| Methode und Pfad | Zweck |
|---|---|
| `POST /api/me/invites` | Einladungslink/QR erzeugen: `mode` (`personal`, `event`), optional `note`, `eventId`. Antwort: URL, Ablauf, Nutzungen. Höchstens 3 aktive Codes |
| `GET /api/me/invites` · `DELETE /api/me/invites/:id` | Eigene Codes mit Zähler; vorzeitig beenden |
| `GET /api/invites/:token` | Vorschau ohne Anmeldung: nur Anzeigename der einladenden Person (nur wenn Profil sichtbar), sonst neutraler Text. Einheitliche 404 bei ungültig/abgelaufen/verbraucht |
| `POST /api/me/invites/:token/redeem` | Nach Anmeldung: legt Anfrage an, die einladende Seite hat durch das Erzeugen **vorab zugestimmt**, die Verbindung gilt nach dem Tipp der Empfängerseite als bestätigt. Die Notiz des Codes wird für **beide** Seiten als private Notiz (`source = invite`) gesetzt, die scannende Seite kann sie vorher ändern. Normale XP-Regeln und Deckel gelten weiter |
| `POST /api/me/contacts/match` | Abgleich (Abschnitt 7) |
| `PUT /api/me/lookup` | „Auffindbar“ und eigene LinkedIn-URL setzen |
| `PUT /api/me/connections/:publicId/note` | Private Notiz |
| `GET /api/me/leaderboard?scope=kontakte` | Rangliste nur unter den eigenen Verbindungen |
| `GET /api/me/suggestions` | Vorschläge aus gemeinsamen Events und Projekten, höchstens 10, nur sichtbare Mitglieder |
| `GET /api/auth/linkedin/start`, `…/callback` | Anmelden mit LinkedIn (Stufe J3) |

Alle Pfade nehmen die Nutzer-Nr. nur aus der Sitzung, adressieren Dritte nur über `public_id`.

### 8.3 Mit LinkedIn anmelden (Stufe J3)

OpenID Connect, Authorization-Code-Fluss mit `state` und PKCE, Bereiche `openid profile email`. Gespeichert wird nur `sub` (Tabelle `auth_identities`). **Kein automatisches Zusammenführen** mit bestehenden Konten über die E-Mail-Adresse, außer bei bestätigter E-Mail **und** vorheriger Anmeldung im Konto (Schutz gegen Kontoübernahme). Neue Konten brauchen weiter einen Zugangscode (Abschnitt 7b). Es werden keine LinkedIn-Token aufbewahrt, kein Zugriff über die Anmeldung hinaus.

### 8.4 Import ins Profil

Neuer Parser neben `cvParse.js`: liest die ZIP im Browser (nur benötigte Dateien, Größen- und Dateizahl-Grenzen gegen Zip-Bomben, nur CSV), erzeugt die gleichen Vorschläge wie der CV-Import (`cvSuggest.js`: Studium, Stationen, Fähigkeiten). **Kein Upload**, keine Speicherung der Datei.

### 8.5 Rangliste

Umschalter **Kontakte · Gruppe · Alle**. „Kontakte“ zeigt nur Verbundene, die mindestens `leaderboard_scope = contacts` gewählt haben, plus mich. Wer „alle“ wählt, erscheint auch dort. Wer „keine“ wählt, erscheint nirgends. Eigener Rang weiterhin nur der eigenen Person.

## 9. Sicherheit und Datenschutz

| Bedrohung | Gegenmaßnahme |
|---|---|
| Aufzählen von Mitgliedern über den Abgleich | Nur bei „auffindbar“, nur Schlüssel von Kontakten, die der Nutzer schon hat, Rate-Limits, Pepper-Hash, keine Nicht-Treffer speichern |
| Einladungslinks werden weitergegeben oder erraten | 128 Bit zufällig, nur Hash gespeichert, Ablauf, Nutzungsgrenze, einheitliche 404 |
| Einladungs-Farming für XP, offener Event-Code | 24 h Laufzeit, 200 Nutzungen, höchstens 3 aktive Codes, XP erst nach Bestätigung, je Paar einmalig, Wochendeckel bleibt, Einladungs-Verbindungen zählen für den Deckel mit |
| Falsche LinkedIn-URL, Identitätsvortäuschung | URL nur Hinweis, nie Beweis; Verbindung nur mit beidseitiger Bestätigung; Melden und Blockieren |
| Kontoübernahme über LinkedIn-Anmeldung | Keine Zusammenführung per E-Mail ohne Anmeldung, `state`/PKCE, nur `sub` speichern |
| Daten Dritter im Adressbuch | Nur im Browser und verschlüsselt im Konto, nie im Klartext auf dem Server, nie an andere Nutzer, Löschung und Export |
| Bösartige ZIP/CSV | Größen- und Dateigrenzen, nur Text verarbeiten, kein Entpacken auf die Platte, Ausgabe nur als Text (React) |
| CSV-Formeln | Werte nie als Formel exportieren (`=`, `+`, `-`, `@` am Anfang neutralisieren) |
| IDOR | Nutzer-Nr. aus Sitzung, Zwei-Konten-Tests |

**Datenschutz:** Der Adressbuch-Import verarbeitet Daten Dritter, die nicht auf der Plattform sind. Weil das Adressbuch nur im Browser und verschlüsselt (für uns unlesbar) liegt und wir nichts an Dritte senden, bleibt das Risiko klein. Trotzdem vor Umsetzung: `docs/dsfa-schwellwert.md` und `docs/verarbeitungsverzeichnis.md` fortschreiben, Datenschutzerklärung ergänzen (Abgleich, Pepper-Hash, LinkedIn-Anmeldung), AVV-Lage klären, weil LinkedIn bei der Anmeldung Daten erhält.

## 10. Stufen

Jede Stufe geht einzeln live und bringt für sich Nutzen.

| Stufe | Inhalt | Warum zuerst |
|---|---|---|
| **J1** | „+ Kontakt“ mit **Einladungslink/QR** (Persönlich und Event-Modus mit 24 h und Herkunftsnotiz), Kontakte-Seite als eine Liste mit Filter, Umschalter Liste · Rangliste mit Bereich **Kontakte**, private Notiz, Punkt für Neues am Menüpunkt | Löst das größte Problem (man erreicht niemanden), ohne LinkedIn, ohne neue Datenschutzfragen |
| **J2** | **Vorschläge** aus gemeinsamen Events und Projekten, „Auffindbar“-Abfrage, eigene LinkedIn-URL im Profil (optional, nur für Verbundene) | Macht Netzwerk lebendig |
| **J3** | **Importer**: LinkedIn-Export und CSV/vCard, Profil-Vorschläge, **Abgleich** mit Mitgliedern, privates Adressbuch (verschlüsselt) | Löst „manuell ausfüllen“ und „bestehende Kontakte mitbringen“ |
| **J4** | **Mit LinkedIn anmelden** (OIDC) | Reibungsarm, aber nur Identität. Eher spät |
| **J5** | **Prüfung der Member Data Portability API**: Zugang, Domänen, Freigabe. **Geprüft 2026-12-16, zurückgestellt** (Abschnitt 11i) | ZIP bleibt Hauptweg |
| **J6** | **Vorstellen („Intro“)** (Abschnitt 7c) und Ideen aus Tranzid, sobald bekannt | Setzt Kontakte und den Punkt in der Oberfläche voraus |

Messgrößen: Anteil Nutzer mit mindestens einer Verbindung nach 7 Tagen, Anteil der Einladungen, die zu Verbindungen führen, Treffer je Import, Abbruchquote im Importer, Meldungen und Blockierungen je 100 Verbindungen.

## 11. Offene Entscheidungen

1. ~~Einladung und Zugangscode~~ **Entschieden (2026-12-15, Laurenz):** Der Zugangscode bleibt der Weg, auf dem Laurenz Leute auf die Plattform holt. Vernetzen per QR/Link gibt es erst danach, zwischen Mitgliedern. Der Link ersetzt den Code nie.
2. ~~Kontaktweg~~ **Entschieden (2026-12-15, Laurenz):** Der freigegebene LinkedIn-Link für Verbundene reicht. Keine E-Mail-Weitergabe, kein Chat.
3. ~~Benachrichtigungen~~ **Entschieden (2026-12-15, Laurenz):** Zuerst nur der Punkt in der Oberfläche. E-Mail kommt später als Einstellung mit Standard „aus“.
4. ~~Rangliste „Kontakte“ als Standard~~ **Entschieden (2026-12-15, Laurenz):** „Nur Kontakte“ ist die vorgeschlagene Voreinstellung in der Sichtbarkeits-Abfrage. Niedrigste Hürde, trotzdem privat.
5. **Hochschul- oder Gruppen-Ebene:** Heute „Gruppe = gleiche Herkunft (Zugangscode)“. Soll es echte Hochschul-Gruppen geben? **Entschieden (2026-12-15, Laurenz):** Nicht in J1 bis J5, aber auf die Liste „Später prüfen“ (Abschnitt 11a).
6. ~~Vorstellen („Intro“)~~ **Entschieden (2026-12-15, Laurenz):** Kommt rein, als Stufe J6 (Abschnitt 7c). Es braucht keinen Chat, weil die Benachrichtigung (Punkt in der Oberfläche) schon entschieden ist. **Offen:** Ideen aus Tranzid, die als gut identifiziert wurden, sollen hier einfließen. Sie lagen mir nicht vor (siehe Abschnitt 11b).
7. **Freigabe Member Data Portability:** Das ist eine EU-Schnittstelle (Digital Markets Act), über die LinkedIn-Mitglieder im EWR und der Schweiz ihre Daten an eine App übergeben können. Für eine App für viele Nutzer verlangt LinkedIn voraussichtlich ein Entwicklerkonto mit **LinkedIn-Unternehmensseite** des Betreibers und eine Freigabe der Berechtigung für Dritt-Apps. **Teilentschieden (2026-12-15, Laurenz):** Laurenz hat ein Unternehmenskonto und kann die Freigabe beantragen. Offen bleibt, mit welcher LinkedIn-Unternehmensseite, und ob LinkedIn die Dritt-App-Berechtigung freigibt. Beides wird vor J5 geklärt. Es blockiert J1 bis J4 nicht.

## 11a. Später prüfen

Ideen, die bewusst nicht in J1 bis J5 liegen und zu einem festen späteren Zeitpunkt (z. B. nach J3) neu bewertet werden:

| Thema | Frage beim Review | Voraussetzung |
|---|---|---|
| **Hochschul-Gruppen** | Reicht „Gruppe = Herkunft des Zugangscodes“, oder braucht es echte Hochschul-Gruppen mit eigener Rangliste? | Genug Mitglieder je Hochschule, Daten zur Herkunft, geklärter Umgang mit Hochschulangaben im Profil |

## 11b. Ideen aus Tranzid (gesichtet 2026-12-16)

Quelle: das Repo Tranzid-2.0 (Prototyp mit Kontakten, Zielen, Matching, QR). Geprüft nach derselben Regel wie oben: nur aufnehmen, was ein Problem löst und die Oberfläche nicht um neue Knöpfe erweitert.

| Idee in Tranzid | Problem | Entscheidung |
|---|---|---|
| Zweiter Grad aus den Kontakten der Kontakte, nur wenn beide Seiten teilen, nichts gespeichert | Man kennt jemanden „über jemanden“, sieht den Weg aber nicht | **Übernehmen** als „Warme Wege“ (Stufe J7, Abschnitt 7d) |
| Warme Vorstellung statt Kaltanfrage | Eine Anfrage ohne Bezug wird oft nicht beantwortet | **Übernehmen**, gleiche Stufe: der Weg über einen gemeinsamen Kontakt ist der Hauptweg |
| QR mit Kontext, Ablauf oder „kein Ablauf“, Notiz des Gescannten | Herkunft geht verloren | Schon umgesetzt (J1, J2) |
| Link zum LinkedIn-Profil, sonst Suche nach Name und Firma | Ohne Link kommt man nicht zur Person | Später, klein: „Auf LinkedIn öffnen“ als Rückfall |
| Tieferer Import (Positionen, Skills, Ausbildung) mit Schalter je Quelle | Profil von Hand ausfüllen | Später: Profilvorschläge aus Profile.csv (Abschnitt 11f) |
| Beziehungsstärke aus Nachrichten, Ziel zu Kontakten per KI, Wischkarten | Wen zuerst ansprechen | **Nicht jetzt.** Braucht die Nachrichten-Datei, eine gespeicherte Kontaktliste und KI. Langfristige Option |
| Ganze Kontaktliste in der Datenbank | Komfort | **Nicht übernehmen**, widerspricht dem Prinzip „Adressbuch bleibt im Browser“ |

## 11c. Umsetzungsstand J1 (Abweichungen von diesem Entwurf)

Umgesetzt: Einladungscodes/QR (persönlich 14 Tage/1 Nutzung, Event 24 Stunden/200 Nutzungen, höchstens 3 aktive), Herkunftsnotiz für beide Seiten, private verschlüsselte Notiz je Kontakt, Kontakte-Seite mit Filter und „+ Kontakt“, Umschalter Liste · Rangliste, Rangliste „Meine Kontakte“, Export ohne Code. Abweichungen:

- **Vorschau nur mit Anmeldung** (`GET /api/me/invites/:token`) statt öffentlich: kein öffentlicher Zugriff auf Namen, einheitliche 404.
- **Code im Besitz des Einladenden verschlüsselt gespeichert** (zusätzlich zum Hash), damit der QR erneut angezeigt werden kann.
- **Rangliste „Kontakte“** zeigt Verbundene mit der bestehenden Ranglisten-Freigabe. Die Dreifach-Freigabe (`none`/`contacts`/`all`) und „nur Kontakte“ als Voreinstellung (Entscheidung 4) folgen in J2 mit der Sichtbarkeits-Abfrage.
- **Punkt für Neues am Menüpunkt „Netzwerk“** und die Vorbelegung der Notiz mit dem Event-Namen aus den Zusagen folgen später.
- Der Reiter „Rangliste“ ist entfallen, die Adresse `/netzwerk/rangliste` bleibt.

## 11d. Umsetzungsstand J2

Umgesetzt: **Vorschläge** („Du kennst vielleicht“, Filter in Kontakte; nur aus gemeinsamen Events und Projekten, höchstens 10, nur Personen, die ihre Teilnahme freigegeben haben), **Rangliste in drei Stufen** (nicht · nur Kontakte · alle; beim ersten Veröffentlichen ist „nur Kontakte“ vorgeschlagen), **LinkedIn-Link** im Profil (streng geprüft, unverifiziert, nur für Verbundene und nur mit Freigabe), **Punkt am Menüpunkt „Netzwerk“** (Zähler offener Anfragen kommt mit `/api/auth/me`), **Notiz-Vorbelegung** mit dem heutigen Event beim Event-Code und ein **fester Code** (Modus `profile`: kein Ablauf, beliebig oft nutzbar, höchstens einer, jederzeit beendbar). Abweichungen:

- Die Frage „Auffindbar“ (Abschnitt 7) ist nach **J3** verschoben, weil sie ohne den Abgleich nichts bewirkt.
- Der feste Code ist ein Merkmal (`invites.permanent`) und kein vierter Wert der Modus-Spalte, weil SQLite die Bedingung nicht ohne Neubau der Tabelle ändern kann.

## 12. Was in der Anfrage noch fehlte

Ergänzt gegenüber den Ausgangsfragen:

- **Verhältnis Zugangscode und Vernetzen-Link** (entschieden, Abschnitt 7b)
- **Benachrichtigung** über Anfragen
- **Entfernen, Blockieren, Melden** aus der Kontaktliste heraus (Funktion existiert, Platz in der Oberfläche fehlt)
- **Löschen und Export** des Adressbuchs, DSGVO-Auskunft
- **Datenschutz Dritter** bei Import (Abschnitt 9)
- **Erster Eindruck bei leerem Netzwerk:** Der Bereich muss mit 0 Kontakten sinnvoll sein (Vorschläge, QR/Link, Import)
- **Fairness der Rangliste** bei vielen Einladungen (Deckel)
- **Messgrößen** (Abschnitt 10)

## 13. Akzeptanzkriterien (für die späteren Stufen)

1. Ohne Konto ändert sich nichts, es entstehen keine Anfragen an `/api/me`.
2. Ohne „auffindbar“ liefert der Abgleich nie einen Treffer, und Antworten unterscheiden sich nicht zwischen „kein Mitglied“ und „nicht auffindbar“.
3. Einladungslinks laufen ab, sind einmalig (bzw. begrenzt) und verraten nichts bei Ungültigkeit.
4. XP aus Verbindungen bleibt je Paar einmalig und gedeckelt, auch bei Einladungen.
5. Von Hand geänderte Profilfelder werden vom Import nie überschrieben.
6. Das Adressbuch liegt nie im Klartext auf dem Server und verschwindet mit der Konto-Löschung.
7. Zwei-Konten-Tests für jede neue Route; e2e prüft Kontakte-Seite, Umschalter und „+ Kontakt“ bei 375 und 1280 px ohne Überlauf; vor dem Merge laufen beide Sicherheitsprüfungen.

## 14. Quellen der LinkedIn-Prüfung

- Sign In with LinkedIn using OpenID Connect (Microsoft Learn, `learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2`)
- Member Data Portability (Member) APIs (`learn.microsoft.com/en-us/linkedin/dma/member-data-portability/member-data-portability-member`)
- Member Snapshot API (`learn.microsoft.com/en-us/linkedin/dma/member-data-portability/shared/member-snapshot-api`)
- Nicht belegt: Aufbau und Dateinamen des LinkedIn-Datenexports (aus Erfahrung, vor J3 mit einem echten Export prüfen)
- Nicht lesbar geprüft: LinkedIn-Hilfeseite zu verbotener Software (Abruf gesperrt), Snapshot-Domänenliste, LinkedIn-API-Nutzungsbedingungen

## 11e. Stand Stufe J6 (Vorstellen)

Umgesetzt: Auf jedem Kontakt gibt es „Vorstellen“. Man wählt einen zweiten eigenen Kontakt, einen festen Grund (gleiches Ziel, Branche, Event, passt zu einem Projekt) und optional einen Satz (höchstens 140 Zeichen, ohne Links oder Kontaktdaten). Beide Seiten sehen die Vorstellung unter Kontakte („Vorstellungen“) und der Punkt am Menü zählt sie mit. Erst wenn beide annehmen, entsteht die Verbindung, beide bekommen die Notiz „Vorgestellt von …“, die vorstellende Person erhält 2 XP (höchstens 10 je Woche). Ablehnen bleibt für alle anderen unsichtbar. Grenzen: 5 Vorstellungen je Woche, 20 offene, 14 Tage Laufzeit, nur zwischen Paaren ohne bestehende Verbindung und ohne Blockade. Tests: `server/test/introductions.test.js`, e2e in `e2e/tests/netzwerk.spec.js`.

## 11f. Stand Stufe J3 (Import und Abgleich)

Umgesetzt: Unter Kontakte → „+ Kontakt“ führt „Kontakte importieren“ zu einer Seite mit der LinkedIn-Anleitung in vier Schritten. Gelesen werden die LinkedIn-ZIP (Connections.csv und Contacts.csv, ohne Entpacken), eine CSV (Google, Outlook) oder eine vCard. Alles passiert im Browser. Zum Abgleich gehen nur SHA-256-Werte von E-Mail und LinkedIn-Kennung an den Server, der sie mit einem eigenen Schlüssel umrechnet und mit den Werten der Mitglieder vergleicht, die unter Ich → Sichtbarkeit „auffindbar“ eingeschaltet haben (Standard aus, nur mit freigegebenem Profil). Treffer zeigen Name und Level mit „Vernetzen“. Grenzen: 2000 Werte je Anfrage, 10 Abgleiche je Tag.

Abweichung vom Entwurf: Das Adressbuch wird gar nicht gespeichert, auch nicht verschlüsselt im Konto. Das ist einfacher und datensparsamer. Wer später erneut abgleichen will, lädt die Datei wieder hoch. Noch nicht umgesetzt: Profilvorschläge aus der LinkedIn-Datei Profile.csv (wie beim CV-Import), und „Einladen“ von Nicht-Mitgliedern (bleibt bewusst beim Zugangscode, den du vergibst).

Datenschutz: Verarbeitungsverzeichnis (2c-2) und Datenschutzerklärung sind ergänzt. Die DSFA-Vorprüfung sollte mit „auffindbar“ erneut angeschaut werden.

## 11g. Stand Stufe J4 (Mit LinkedIn anmelden)

Umgesetzt, aber **aus, bis Zugangsdaten gesetzt sind** und noch nicht gegen das echte LinkedIn getestet (die Tests bilden LinkedIn nach). Ablauf: Unter „Mein Konto“ gibt es „Mit LinkedIn verknüpfen“. Danach erscheint auf der Anmelden-Seite „Mit LinkedIn anmelden“. Der Server nutzt den OpenID-Connect-Ablauf (Scope `openid profile email`), tauscht den Code serverseitig und liest die Kennung (`sub`) über den Userinfo-Endpunkt. Gespeichert wird nur ein Suchwert der Kennung. Neue Konten entstehen weiter nur mit E-Mail und Zugangscode; eine unbekannte LinkedIn-Kennung führt zu einem Hinweis, nie zu einem neuen Konto oder einer Zusammenführung über die E-Mail.

Einrichtung durch dich (einmalig):
1. Auf https://www.linkedin.com/developers/ eine App anlegen (mit deiner Unternehmensseite).
2. Unter „Products“ „Sign In with LinkedIn using OpenID Connect“ hinzufügen.
3. Unter „Auth“ als Redirect-URL eintragen: `https://student.laurenz-polanski.de/api/auth/linkedin/callback`.
4. Client-ID und Client-Secret als `LINKEDIN_CLIENT_ID` und `LINKEDIN_CLIENT_SECRET` in der Server-Umgebung setzen und neu starten. Ohne beide Werte bleibt die Funktion unsichtbar.

Offen: PKCE wird nicht genutzt (das Client-Secret liegt nur auf dem Server); echter Test nach der Einrichtung.

## 11h. Stand Stufe J7 (Warme Wege)

Umgesetzt wie in Abschnitt 7d: Einstellung „Über gemeinsame Kontakte erreichbar“ unter Ich → Sichtbarkeit (Standard aus), auf fremden Profilen „Gemeinsame Kontakte“ mit „Vorstellen lassen“ als Hauptweg und „Direkt vernetzen“ als zweitem Weg, „Bitten um Vorstellung“ bei den Kontakten. Nimmt der vermittelnde Kontakt an, entsteht ein normales Vorstellen (J6) mit der bittenden Person als schon zugestimmt. Tests: `server/test/warm-paths.test.js`, e2e in `netzwerk.spec.js` und `sichtbarkeit.spec.js`. Datenschutz: Verarbeitungsverzeichnis 2c-4 und Datenschutzerklärung ergänzt.

## 11i. Stand Stufe J5 (Prüfung Member Data Portability API, 2026-12-16)

**Geprüft, nicht gebaut. Der Export-ZIP bleibt der Hauptweg.**

Test mit Laurenz' eigenem EWR-Konto: Eine eigene LinkedIn-App mit der Standard-Unternehmensseite für „Member Data Portability (Member)" und dem Produkt „Member Data Portability API (Member)" (Scope `r_dma_portability_self_serve`). Abfrage `GET /rest/memberSnapshotData?q=criteria` mit `Linkedin-Version: 202312`, Antwort seitenweise. Dabei wurden nur Domänennamen, Anzahl und Feldnamen ausgewertet, keine Inhalte.

Ergebnis: Die Domäne `CONNECTIONS` ist vorhanden (Felder Firma, Verbunden seit, E-Mail, Vorname, Nachname, Position, URL). Dazu `INVITATIONS` mit Profil-URLs, `INBOX`, `ENDORSEMENTS`, `POSITIONS`, `SKILLS`, `PROFILE`. Das entspricht dem Export-ZIP.

Entscheidung (Laurenz, 2026-12-16): J5 wird zurückgestellt. Gründe: Der ZIP-Import deckt dieselben Felder ab. Für andere Mitglieder wäre das Produkt „(3rd Party)" nötig, das LinkedIn freigeben muss (Geschäftsüberprüfung, Datenschutzerklärung mit Nennung des Abrufs, voraussichtlich eigene dritte App). Der Server müsste Tokens und Kontaktdaten verarbeiten, was dem Grundsatz widerspricht, dass die Kontaktliste nicht gespeichert wird. Neu bewerten, wenn die Plattform wächst.

Nächste Idee aus dem Befund: Profilvorschläge aus `Positions` und `Skills` des Exports, im Browser ausgewertet und nicht gespeichert; Nähe zu Kontakten aus Einladungen und Nachrichten als eigene Stufe mit Datenschutzprüfung.

## 11j. Stand Stufe J8 (Einladungen durch Mitglieder, Entscheidung 2026-12-17)

Laurenz: Jedes Mitglied darf **5 Einladungen insgesamt** vergeben, **ab Level 2**. Umsetzung:
- Eine Einladung ist ein normaler Zugangscode (einmal nutzbar, ohne Ablauf) mit Besitzer; die Anmeldung bleibt unverändert. Der Link `/anmelden?code=…` füllt den Code vor und wählt „Registrieren“.
- Zurückziehen einer noch offenen Einladung gibt den Platz zurück, eingelöste sind verbraucht. Das Kontingent (`users.invite_quota`, Standard 5) kann der Admin je Person ändern, offene Einladungen einer Person lassen sich sperren.
- Die eingeladene Person erbt Herkunft und Gruppe der einladenden (Rangliste „Gruppe“). Beide erscheinen sich gegenseitig als Vorschlag zum Vernetzen. Die einladende Person bekommt 5 XP, wenn das Konto aktiviert wurde.
- Die E-Mail der eingeladenen Person sieht die einladende nie, den Namen erst nach dem Vernetzen.
- Oberfläche: Netzwerk → Kontakte → „+ Kontakt“ → „Auf den Student Hub einladen (x von 5 übrig)“. Tests: `server/test/member-invites.test.js`, e2e in `netzwerk.spec.js` und `konten.spec.js`. Datenschutz: Verarbeitungsverzeichnis 2c-5.
