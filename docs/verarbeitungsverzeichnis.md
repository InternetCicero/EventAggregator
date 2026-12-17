# Verzeichnis der Verarbeitungstätigkeiten (Art. 30 DSGVO), Student Hub

Vorlage zum Ausfüllen und Pflegen durch den Verantwortlichen. Stand: 2026-12-09 (Spec `docs/specs/2026-12-08-konten.md`).
Vor dem Einschalten der Konten (`AUTH_ENABLED=true`) prüfen und die markierten Felder ergänzen.

**Verantwortlicher:** Laurenz Polanski, Anschrift und Kontakt wie im Impressum (`/impressum`), E-Mail für Datenschutzanfragen: consulting@laurenz-polanski.de
**Datenschutzbeauftragter:** nicht benannt (voraussichtlich nicht erforderlich, bitte prüfen)

## 1. Besucherstatistik (besteht bereits)

| Feld | Inhalt |
|---|---|
| Zweck | Reichweitenmessung ohne Personenbezug |
| Betroffene | Besucher der Seite |
| Daten | Tag, Seitenmuster, Tageshash (Salz nur im Arbeitsspeicher), Verweildauer, Gerätekategorie; keine IP, keine Cookies |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f (berechtigtes Interesse), Daten ohne Personenbezug |
| Löschfristen | Einzelaufrufe nach 2 Tagen zu Tageswerten verdichtet, Tageswerte nach 395 Tagen gelöscht |

## 2. Konten (neu)

| Feld | Inhalt |
|---|---|
| Zweck | Anmeldung, Synchronisation von Merkliste und Profil über Geräte, Zuordnung zur Herkunftsgruppe (Zugangscode) |
| Betroffene | Mitglieder mit Konto (mindestens 16 Jahre) |
| Daten | E-Mail-Adresse (verschlüsselt gespeichert), Herkunft (Name des Zugangscodes), Zeitpunkt der Zustimmung und Altersbestätigung, Zeit der letzten Anmeldung, Sitzungen (Gerätekategorie, gekürzte IP, Zeiten), Merkliste und Profil (vom Mitglied bestimmt), Sicherheitsprotokoll (Art des Ereignisses, gekürzte IP, Zeit) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Nutzungsverhältnis); Sicherheitsprotokoll Art. 6 Abs. 1 lit. f (Schutz vor Missbrauch) |
| Empfänger | Mail-Anbieter manitu GmbH, St. Wendel, Deutschland (Versand der Anmelde-Codes über `mail.manitu.de`, Auftragsverarbeiter): AV-Vertrag nach Art. 28 **[Abschluss im Kunden-Menü mein.manitu.de steht noch aus, Datum hier eintragen und PDF ablegen]**; Hoster Google Cloud (VM in `us-central1`, USA): Cloud Data Processing Addendum (enthält Standardvertragsklauseln), im Google-Konto angenommen am 09.12.2026, PDF abgelegt **[Ablage bestätigen]** |
| Drittland | USA (Hosting), siehe oben; zusätzlich Schutz durch Verschlüsselung der E-Mail-Adresse im Ruhezustand |
| Löschfristen | Unbestätigte Registrierungen 24 Stunden; Einmal-Codes 10 Minuten (die Adresse in der Anfrage wird dann entfernt, der Suchwert ohne Klartext noch eine Stunde für die Drosselung); Sitzungen bis Ablauf (höchstens 90 Tage); Sicherheitsprotokoll 90 Tage; Konten ohne Anmeldung 24 Monate (Hinweis-Mail 30 Tage vorher); auf Wunsch sofort; Sicherungen enthalten Gelöschtes noch bis zu 14 Tage |
| Technische und organisatorische Maßnahmen (Art. 32) | HTTPS mit HSTS, CSP, Anmeldung ohne Passwort per Einmal-Code, Sitzungen nur als Hash, Feldverschlüsselung der E-Mail (AES-256-GCM), Rate-Limits, Sperre nach Fehlversuchen, getrennte Admin-Anmeldung, Protokollierung ohne Geheimnisse, Sicherungen nur für root lesbar, SSH nur mit Schlüssel, automatische Sicherheitsupdates, Firewall (siehe `deploy/DEPLOY.md`, Abschnitt 10) |

### 2a. Teilnahmen und XP (Vision Stufe C)

| Feld | Inhalt |
|---|---|
| Zweck | Zusagen und Teilnahmen festhalten, XP, Level und persönliche Statistik |
| Daten | Event-Nummer, Titel, Datum, Kategorie, Status, optionaler Nachweistext (verschlüsselt), XP-Buchungen (Art, Bezug, Punkte, Zeit) |
| Sichtbarkeit | nur das Mitglied selbst (bis zu einer eigenen Freigabe in Stufe E) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b |
| Löschfristen | mit dem Konto; einzelne Teilnahmen jederzeit durch das Mitglied (die gebuchten XP bleiben bestehen, damit sie sich nicht vervielfachen lassen) |

### 2b. Öffentliches Profil und Sichtbarkeit (Vision Stufe E)

| Feld | Inhalt |
|---|---|
| Zweck | freiwillige Selbstdarstellung gegenüber angemeldeten Mitgliedern, „Wer ist dabei“, gegenseitige Teilnahme-Bestätigung, Melden und Blockieren |
| Daten | Anzeigename (Pseudonym erlaubt), Kurztext, Arbeitstyp, optional Studienfach, Stadt, Zielarten; zufällige öffentliche Kennung; Freigaben (Profil, Teilnahmen, Rangliste); Bestätigungen; Meldungen (Melder, Ziel, Grund); Blockierungen |
| Sichtbarkeit | nur angemeldete Mitglieder, nur nach ausdrücklicher Freigabe, nicht für Blockierte; Betreiber sieht Meldungen und kann Profile ausblenden |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. a (Einwilligung durch die Freigabe, jederzeit widerrufbar); Meldungen lit. f (Schutz der Mitglieder) |
| Löschfristen | mit dem Konto; Profil jederzeit durch das Mitglied; Meldungen mit dem Konto des Melders (Verweis entfällt) |
| Schwellwertanalyse DSFA | `docs/dsfa-schwellwert.md` |

### 2c. Vernetzen und Rangliste (Vision Stufe F)

| Feld | Inhalt |
|---|---|
| Zweck | gegenseitig bestätigte Kontakte, freiwillige Rangliste |
| Daten | Verbindung (beide Nutzer, Anfragender, Status, Zeiten); für die Rangliste die XP-Summen (nur bei Freigabe) |
| Sichtbarkeit | Verbindungen nur den Beteiligten; Rangliste nur Mitgliedern, die sie freigegeben haben (Name, Level, XP) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Kontakte), lit. a (Rangliste, Freigabe widerrufbar) |
| Löschfristen | mit dem Konto; Kontakte jederzeit lösbar |

### 2c-2. Kontakte importieren und „auffindbar“ (Netzwerk Stufe J3)

| Feld | Inhalt |
|---|---|
| Zweck | Mitglieder wiederfinden, die man schon kennt, ohne Suche oder Verzeichnis |
| Daten | Kontaktliste des Nutzers nur im Browser (wird nicht übertragen oder gespeichert). Zum Abgleich: SHA-256-Werte von E-Mail und LinkedIn-Kennung, serverseitig mit HMAC (Schlüssel aus dem Pepper) in einen Suchwert umgerechnet, nur für die Dauer der Anfrage. Für auffindbare Mitglieder: gesalzene Suchwerte ihrer E-Mail und LinkedIn-Kennung (`member_network.match_*_key`) |
| Sichtbarkeit | Treffer sehen nur Name und Level. Auffindbar nur nach Einschalten (Standard aus) und nur mit freigegebenem Profil |
| Schutz | höchstens 2000 Werte je Anfrage und 10 Abgleiche je Tag; Nichttreffer werden nicht gespeichert oder protokolliert; Blockierte und bereits Verbundene tauchen nicht auf |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. a (Einschalten von „auffindbar“, jederzeit widerrufbar); lit. b für die Nutzung des Abgleichs |
| Löschfristen | Suchwerte werden beim Ausschalten gelöscht, sonst mit dem Konto |
| Hinweis | Mit dem Abgleich erfährt der Nutzer nur von Mitgliedern, die es erlaubt haben. Das Risiko, per Raten einzelner Adressen Treffer zu prüfen, ist durch Opt-in, Tageslimit und Profilfreigabe begrenzt. |

### 2c-3. Anmeldung mit LinkedIn (Netzwerk Stufe J4, optional)

| Feld | Inhalt |
|---|---|
| Zweck | bequemeres Anmelden bei bestehenden Konten |
| Daten | Suchwert (HMAC) der LinkedIn-Kennung `sub` in `auth_identities`. Name, E-Mail, Foto und Token werden abgefragt, aber nicht gespeichert |
| Empfänger | LinkedIn (Irland) als eigenständig Verantwortlicher beim Anmelden bei LinkedIn |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. a (Verknüpfung, jederzeit lösbar) |
| Löschfristen | Verknüpfung beim Lösen oder mit dem Konto |
| Schutz | Zustand (state) verschlüsselt im Cookie, 10 Minuten, SameSite Lax; keine Kontoerstellung und keine Zusammenführung über E-Mail; nur wenn `LINKEDIN_CLIENT_ID` und `LINKEDIN_CLIENT_SECRET` gesetzt sind |

### 2c-4. Warme Wege (Netzwerk Stufe J7)

| Feld | Inhalt |
|---|---|
| Zweck | Bitte um Vorstellung über einen gemeinsamen Kontakt |
| Daten | Einstellung „erreichbar“ (`member_network.reachable`); Bitte (`intro_requests`): Beteiligte, Grund, Satz verschlüsselt, Status, Zeiten. Die Wege (gemeinsame Kontakte) werden bei jedem Aufruf berechnet und nicht gespeichert |
| Sichtbarkeit | gemeinsame Kontakte nur zwischen Mitgliedern, die beide „erreichbar“ eingeschaltet haben (Standard aus); die Bitte sieht nur der vermittelnde Kontakt |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. a (Einschalten, jederzeit widerrufbar) |
| Löschfristen | Bitten laufen nach 14 Tagen ab und werden mit dem Konto gelöscht |

### 2c-5. Einladungen durch Mitglieder (Netzwerk Stufe J8)

| Feld | Inhalt |
|---|---|
| Zweck | Mitglieder ab Level 2 laden bis zu 5 Personen auf die Plattform ein |
| Daten | Zugangscode mit Besitzer (`access_codes.owner_user_id`), Code verschlüsselt (`code_enc`) bis zur Einlösung nutzbar; beim neuen Konto `invited_by` und `invited_code_id`; Kontingent (`users.invite_quota`, Standard 5) |
| Sichtbarkeit | Einladende sehen den Zustand (offen, eingelöst, zurückgezogen), nie die E-Mail der eingeladenen Person, den Namen erst nach dem Vernetzen. Der Admin sieht, wer wen eingeladen hat, und kann Einladungen sperren |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b (Nutzung der Plattform) und lit. f (Missbrauchsschutz durch Nachvollziehbarkeit der Einladung) |
| Löschfristen | Mit dem Konto der einladenden Person bleibt der Code ohne Besitzer erhalten (Nutzungszähler), die Verknüpfung `invited_by` wird dabei aufgelöst |

### 2d. Projekte und Empfehlungen (Vision Stufe G)

| Feld | Inhalt |
|---|---|
| Zweck | Projekte anbieten und gemeinsam abschließen, Empfehlungen zwischen Beteiligten |
| Daten | Projekttexte, Mitgliedschaften und Abschluss-Bestätigungen, Empfehlungstexte (verschlüsselt), Freigabestatus |
| Sichtbarkeit | offene Projekte für angemeldete Mitglieder mit freigegebenem Profil; Empfehlungen erst nach Freigabe durch die empfohlene Person |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b; Empfehlung auf dem Profil lit. a (Freigabe) |
| Löschfristen | mit dem Konto; eigene Projekte/Empfehlungen jederzeit |

### 2e. Freischaltungen (Vision Stufe I)

| Feld | Inhalt |
|---|---|
| Zweck | Punkte gegen redaktionelle Inhalte einlösen |
| Daten | welche Ressource, Kosten, Zeitpunkt |
| Sichtbarkeit | nur das Mitglied; Betreiber sieht Zählungen je Ressource |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b |
| Löschfristen | mit dem Konto |

## 3. Eingereichte Events und Stellen (besteht bereits)

| Feld | Inhalt |
|---|---|
| Zweck | Sammlung und Moderation von Events und Stellen |
| Daten | Inhalte der Einreichung, optional Name der einreichenden Person; bei Stellen die in der Einreichung genannten Kontaktpersonen (Einwilligung wird bestätigt) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. a/f |
| Löschfristen | Stellen laufen nach Fristablauf bzw. 90 Tagen ohne Aktualisierung ab; Löschung auf Anfrage |

## Pflege

- Bei jeder neuen Funktion mit personenbezogenen Daten (Stufe 2: Profile, "Ich bin dabei") dieses Verzeichnis und die Datenschutzerklärung aktualisieren und eine Datenschutz-Folgenabschätzung (Art. 35) prüfen.
- Mindestens einmal im Jahr durchsehen.
