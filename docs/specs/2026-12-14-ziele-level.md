# Spec: Ziele mit eigenen Schritten und Fortschritt (Vision Stufe B)

- **Status:** Approved
- **Approved:** 2026-12-14
- **Version:** 1.0 (ersetzt die Fassung 0.1 mit festen Bausteinen)
- **Umsetzung:** Schritte 1 bis 4 umgesetzt (2026-12-14)
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-14
- **Baut auf:** `docs/vision.md` (Stufe B), `2026-12-11-profil-v2.md` (Ziele im Profil, Prompt für die eigene KI), `2026-12-08-konten.md` (verschlüsselte Synchronisierung)
- **Sicherheitsvorgabe:** Neue Profildaten, die auch im Konto liegen können. Vor dem Merge laufen beide Sicherheitsprüfungen (Abschnitt 10).

## 0. Warum Fassung 0.2

Fassung 0.1 leitete den „Stand“ aus festen Bausteinen ab („Studium angegeben“, „Event vorgemerkt“). Das hat sich im Test als falsch herausgestellt:

- Die Bausteine messen, wie **vollständig das Profil** ist, nicht, wie weit man bei seinem **Ziel** ist. „Studium angegeben“ ändert nichts daran, ob jemand etwas gelernt hat.
- Die Liste war für jede Person gleich. Was für ein Ziel wirklich nötig ist, kann eine feste Regel nicht wissen; dafür bräuchte es Verständnis des Ziels.
- Eintragen ist keine Leistung. Ein Fortschritt, der aus Eingaben entsteht, ist Profilpflege mit dem Etikett „Fortschritt“.

Diese Fassung dreht das um: **Fortschritt ist, was die Person selbst als Schritt festlegt und abhakt.** Später (Stufe C) kommt belegte Teilnahme dazu.

## 1. Business Case: Nutzen für die Person

### Das Problem

1. **Zu viel Auswahl, keine Richtung.** Dutzende Events pro Woche, aber kein Maßstab, was für das eigene Ziel zählt.
2. **Ziel ohne Plan.** „Ich will ins Consulting“ ist ein Wunsch, kein Vorhaben. Man weiß nicht, welche konkreten Schritte dazugehören, und schiebt sie auf.
3. **Das Profil gibt nichts zurück.** Wer Studium, Erfahrung und Ziele einträgt, bekommt Empfehlungen, aber keine Antwort auf „Was tue ich als Nächstes?“.

### Was Stufe B daran ändert

Aus einem Ziel wird eine **kurze Liste eigener Schritte** (zum Beispiel „3 Fallstudien üben“, „Case-Buch durcharbeiten“, „2 Beratungen anschreiben“). Man legt sie selbst fest oder lässt sie von der **eigenen KI** vorschlagen und übernimmt, was passt. Abgehakt wird, was man getan hat. Daraus entsteht der Fortschritt.

| Frage der Person | Antwort durch Stufe B | Nutzen |
|---|---|---|
| Was gehört zu meinem Ziel? | Eigene, konkrete Schritte; Vorschlag per eigener KI | Aus dem Wunsch wird ein Plan |
| Was tue ich als Nächstes? | Der erste offene Schritt, überall sichtbar (Profil, „Für dich“) | Weniger Entscheidungsmüdigkeit, sofort starten |
| Komme ich voran? | Anteil abgehakter Schritte, vier Stufen | Sichtbarer Fortschritt, der echtes Tun abbildet |
| Passt der Plan zu mir? | Schritte sind frei änderbar | Keine Standardliste, die für niemanden stimmt |

### Warum das ehrlicher ist

- **Die Person bestimmt, was zählt.** Wir behaupten nicht zu wissen, was für ein Ziel nötig ist. Wer eine KI nutzt, bringt deren Wissen mit; wir bauen keine KI ein.
- **Abgehakt heißt getan**, nicht „eingetragen“. Es gibt keine Punkte für Profilpflege.
- **Wachstum ohne Umbau:** Sobald es später eine KI-Auswertung auf unserer Seite gibt, kann sie dieselben Schritte vorschlagen oder bewerten. Das Datenmodell ändert sich dafür nicht.

### Woran wir merken, dass es wirkt

Ohne Tracking einzelner Personen: erstens Anteil der Ziele mit mindestens einem Schritt (über die bestehende anonyme Statistik, nach Datenschutzprüfung), zweitens qualitativ bei etwa fünf Testnutzern („Ich wusste danach, was ich als Nächstes tue“).

### Risiken und Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| Leere Seite: Schritte selbst zu formulieren ist Arbeit | Der Prompt für die eigene KI liefert einen Vorschlag; Schritte sind kurze Sätze; ein Schritt genügt zum Start |
| Schritte werden nie abgehakt, Fortschritt wirkt wie Versagen | Kein roter Balken, kein Rückstand, kein Verfall. Der Start ist Normalzustand |
| Beliebige Texte der KI gelangen ungeprüft ins Profil | Antwort wird wie beim CV-Import mit Zulassungsliste, Längengrenzen und Kontaktdaten-Filter geprüft und erst nach Auswahl übernommen |
| Falsche Genauigkeit („Stufe 3“ als Urteil) | Die Stufe zeigt nur den Anteil abgehakter eigener Schritte, nichts darüber hinaus |

## 2. Leitplanken

- **Alles beim Nutzer.** Schritte liegen wie das Profil im Browser, optional verschlüsselt im Konto. Keine neue Datenhaltung auf dem Server.
- **Keine KI auf unserer Seite.** Der Prompt läuft in der KI der Person, unter ihrer Verantwortung.
- **Nichts wird automatisch übernommen.** Vorschläge der KI sind sichtbar und abwählbar, genau wie beim CV-Import.
- **Der Stand zählt nur Getanes.** Der Anteil abgehakter Schritte; keine Ableitung aus Profilangaben.
- **Ohne Konto voll nutzbar.** XP gibt es weiter nur mit Konto (Stufe C); Schritte und Fortschritt nicht.
- **Führen, nicht erklären:** wenig Text, ein nächster Schritt, Details eingeklappt, mobil zuerst.

## 3. Scope

- Je Ziel bis zu **8 Schritte** (Text, erledigt ja/nein), frei änderbar
- Schritte von Hand anlegen, abhaken, bearbeiten, löschen, umsortieren (nach oben/unten)
- **Ideen als Starthilfe:** je Zielart drei redaktionelle Beispielschritte zum Antippen und Anpassen, wie ein kleines Tutorial
- **Hauptziel:** Ein Ziel lässt sich als Hauptziel festlegen; es erscheint in „Für dich“
- **Prompt für die eigene KI** und Feld zum Einfügen der Antwort; Auswahl der Vorschläge
- **Stand je Ziel** aus dem Anteil abgehakter Schritte, mit den vier Stufennamen
- Anzeige in der Karte „Ziele“ (`/profil`) und als Hinweis in „Für dich“
- Ersatz der Anzeige mit festen Bausteinen (Stufe B, Schritt 1 und 2 aus Fassung 0.1) durch das neue Modell
- Erweiterung der Profil-Bereinigung und der Server-Prüfung für die neue Datenform

## 4. Non-Goals

- Keine festen Bausteine, keine Ableitung des Stands aus Studium, Fähigkeiten oder Merkliste
- **Kein Bonus in der Event-Rangfolge** für einen Schritt (Fassung 0.1, Abschnitt 7 entfällt): Ohne Verknüpfung zwischen Schritt und Event wäre das geraten. Die Verknüpfung kommt mit Stufe C.
- Keine XP, keine Teilnahme-Bestätigung (Stufe C). **XP gibt es nur mit Konto** (Entscheidung 2026-12-14).
- Kein Vergleich mit anderen, kein Leaderboard, keine öffentliche Anzeige (Stufen E und F)
- Keine KI-Bewertung des Plans auf unserer Seite
- Keine Fristen, Erinnerungen oder Benachrichtigungen
- Keine Vorlagen, die automatisch Fortschritt zählen: Ideen werden nur auf Wunsch übernommen und erst nach dem Übernehmen gezählt

## 5. Datenmodell

Jedes Ziel im Profil (`goals[]`) bekommt ein optionales Feld:

| Feld | Inhalt | Grenzen |
|---|---|---|
| `steps` | Liste `{ text, done }` | höchstens 8 je Ziel; `text` höchstens 100 Zeichen, nicht leer; `done` ist `true` oder `false` |

- Profilversion bleibt 2. Ein fehlendes `steps` bedeutet „keine Schritte“; vorhandene Profile bleiben unverändert gültig. Keine Migration.
- Die Reihenfolge der Liste ist die Reihenfolge der Schritte. „Nächster Schritt“ ist der erste mit `done: false`.
- Doppelte Texte (ohne Groß- und Kleinschreibung) innerhalb eines Ziels werden zusammengefasst.
- Bereinigung im Browser (`sanitizeProfile`) und Prüfung auf dem Server (`PROFILE_LISTS`/Listengrenzen) kennen das Feld: Zulassungsliste, Längen, Typen; `done` wird zu einem echten Wahrheitswert.

## 6. Stand

Der Stand folgt dem Anteil abgehakter Schritte eines Ziels:

| Bedingung | Stufe | Name |
|---|---|---|
| Keine Schritte angelegt | – | kein Name; Aufforderung „Schritte festlegen“ |
| Schritte da, keiner abgehakt | 1 | Deckblatt-Autor |
| mehr als 0, bis unter 50 % abgehakt | 2 | Folienschmied |
| 50 % bis unter 100 % abgehakt | 3 | Storyline-Stratege |
| alle abgehakt **und mindestens 3 Schritte** | 4 | Dirigent der Decks |

- Mit weniger als 3 Schritten ist Stufe 3 die höchste. Ein einzelner Schritt soll nicht „Dirigent“ ergeben.
- Es gibt keinen Rückfall und keinen Verfall: Nichts wird schlechter, weil Zeit vergeht.
- Die Namen gelten nur für den Stand (Entscheidung 2026-12-14), nicht für XP.

## 7. Oberfläche (mobil zuerst)

**Karte „Ziele“ auf `/profil`**, je Ziel:

```
Praktikum finden · Consulting            Folienschmied
[■■□□]   2 von 5 Schritten erledigt
☑ Lebenslauf auf Beratung zuschneiden
☐ 3 Fallstudien üben          ← nächster Schritt
☐ 2 Beratungen anschreiben
[+ Schritt hinzufügen]   [Schritte per KI vorschlagen ›]
```

- Erledigte Schritte antippen oder per Checkbox abhaken; ein Fehlklick lässt sich zurücknehmen.
- Ohne Schritte steht dort die Aufforderung „Schritte festlegen“ mit drei Wegen: **Ideen** (drei Beispielschritte zur Zielart, je ein Tipp zum Übernehmen), von Hand, per KI. Die Ideen sind der Einstieg, weil sie keine Vorarbeit verlangen.
- Mit mehr als einem Ziel steht je Ziel „Als Hauptziel festlegen“; das Hauptziel steht oben und mit Markierung.
- Bearbeiten, Löschen und Umsortieren sind eingeklappt unter „Bearbeiten“; die Hauptaktion bleibt das Abhaken.
- **„Schritte per KI vorschlagen“** öffnet das Einfügefeld aus dem CV-Import: Prompt kopieren, in der eigenen KI ausführen, Antwort einfügen, Vorschläge einzeln übernehmen.

**„Für dich“:** über der Liste ein einzeiliger Hinweis zum **Hauptziel** (ohne Auswahl das erste Ziel): „Dein Ziel: Praktikum finden · Folienschmied. Nächster Schritt: 3 Fallstudien üben ›“ (Link zum Profil). Ohne Ziel: „Ziel setzen ›“. Ohne Schritte: „Schritte festlegen ›“.

## 8. Prompt für die eigene KI

- Wie beim CV-Import: fester Text, im Browser erzeugt, nur kopierbar. Es geht nichts an unseren Server.
- Inhalt: Zielart, Bereich, Zeitraum; optional (Haken, standardmäßig **aus**) Studienfach und Namen der Fähigkeiten, damit die Vorschläge persönlicher werden. Notizen und Texte aus Erfahrung gehen nie in den Prompt.
- Auftrag: 4 bis 6 konkrete, kleine, überprüfbare Schritte, in der Reihenfolge, je höchstens 100 Zeichen, **nur JSON**: `{ "steps": [ { "text": "…" } ] }`.
- Auswertung wie `parseAiJson` beim CV: erstes JSON-Objekt, nur das Feld `steps`, Typ- und Längenprüfung, Kontaktdaten-Filter, Duplikate, Obergrenze 8 abzüglich vorhandener Schritte; danach Vorschau mit Auswahl.

## 9. Akzeptanzkriterien

- **AC-1:** Je Ziel lassen sich bis zu 8 Schritte anlegen, bearbeiten, abhaken, löschen und umsortieren; mehr werden abgelehnt mit Hinweis.
- **AC-2:** Der Stand folgt dem Anteil abgehakter Schritte nach Abschnitt 6, inklusive Sonderfall „weniger als 3 Schritte“ und „keine Schritte“.
- **AC-3:** Der nächste Schritt ist der erste offene und steht in der Karte „Ziele“ und im Hinweis in „Für dich“.
- **AC-4:** Der Stand ändert sich sofort beim Abhaken, ohne erneutes Laden, und lässt sich zurücknehmen.
- **AC-5:** Der Prompt enthält nur Zielart, Bereich, Zeitraum und nur mit gesetztem Haken Studienfach und Fähigkeitsnamen; nie Notizen, Erfahrung oder Kontaktdaten. Er geht an keinen Server.
- **AC-6:** Die Auswertung der KI-Antwort übernimmt nur Texte im Feld `steps`, kürzt auf 100 Zeichen, verwirft leere, doppelte und Einträge mit Kontaktdaten (E-Mail, Telefon, Links), ignoriert alle anderen Felder und Prototyp-Namen, und übernimmt erst nach Auswahl.
- **AC-7:** Fehlerhafte oder unpassende Antworten (kein JSON, Text davor und danach, falsche Typen, sehr lang) ergeben eine verständliche Meldung und keine Änderung.
- **AC-8:** Bereinigung im Browser und Prüfung auf dem Server lassen nur `steps` mit `text` (String, 1 bis 100 Zeichen) und `done` (Wahrheitswert) zu, höchstens 8 je Ziel; Unbekanntes wird verworfen oder abgelehnt.
- **AC-9:** Schritte werden verschlüsselt wie das übrige Profil im Konto gespeichert; ohne Konto bleiben sie im Browser. Der Export enthält sie, das Löschen entfernt sie.
- **AC-10:** Texte werden nur als Text angezeigt (kein HTML).
- **AC-11:** Ohne Ziele, ohne Schritte, bei vorhandenen alten Profilen ohne `steps`: kein Fehler, nichts erfunden.
- **AC-12:** Tastaturbedienung, Checkbox mit Beschriftung, Fortschritt mit Textalternative („Stufe 2 von 4: Folienschmied, 2 von 5 Schritten erledigt“), Farbe ist nicht der einzige Hinweis, Touch-Ziele mindestens 44 px.
- **AC-13:** Die Seite mit drei Zielen und je 8 Schritten bleibt ohne Überlauf auf dem Handy; die Rechnung dauert unter 50 ms.
- **AC-15:** Je Zielart gibt es drei Ideen; ein Tipp übernimmt sie als Schritt (änderbar), bereits vorhandene gleiche Schritte werden nicht doppelt angelegt, und nichts zählt, bevor es übernommen wurde.
- **AC-16:** Ein Ziel lässt sich als Hauptziel festlegen. Technisch rückt es an die erste Stelle der Zielliste (kein neues Feld); „Für dich“ zeigt dieses Ziel.
- **AC-14:** Die frühere Bausteinanzeige und der zugehörige Rechenkern sind entfernt; keine Funktion verlässt sich noch darauf.

## 10. Sicherheit und Datenschutz

- **Neue Profildaten:** freier Text des Nutzers (Schritte). Er wird in Bereinigung und Server-Prüfung begrenzt (Länge, Anzahl, Typ) und nur als Text ausgegeben.
- **KI-Antwort ist nicht vertrauenswürdig:** gleiche Absicherung wie beim CV-Import (Zulassungsliste, Prototyp-Schutz, Kontaktdaten-Filter, Größenbegrenzung, kein `eval`, kein HTML).
- **Prompt:** enthält bewusst wenig; der Haken für Studienfach und Fähigkeiten ist aus und wird beim Anhaken erklärt (geht in die eigene KI, nicht zu uns).
- **Server:** Die Listengrenzen für `goals` bleiben; ergänzt wird die Prüfung der verschachtelten Schritte. Größe des Profils bleibt durch bestehende Grenzen beschränkt.
- **Datenschutzerklärung:** ein Satz zu Schritten und zum Prompt (wie beim CV).
- Vor dem Merge der Schritte mit Daten und Server laufen beide Sicherheitsprüfungen; Prüfpunkte: Eingaberandfälle, Prototyp-Schlüssel, Größe, Rechenzeit, Server-Validierung, Export und Löschen.

## 11. Umsetzung in Schritten

Jeder Schritt geht einzeln live.

1. **Daten und Rechnung:** `steps` in Bereinigung und Server-Prüfung; Rechnung des Stands aus Schritten (`goalProgress.js`); die alte Bausteinrechnung und ihre Anzeige entfallen. Tests zu AC-2, AC-8, AC-11, AC-13, AC-14. Sicherheitsprüfung.
2. **Anzeige und Bedienung auf `/profil`:** Schritte anlegen, abhaken, ändern, umsortieren; Ideen als Starthilfe; Hauptziel; Stand je Ziel. Tests zu AC-1, AC-3, AC-4, AC-10, AC-12, AC-15, AC-16.
3. **Eigene KI:** Prompt, Einfügefeld, Auswertung, Vorschau und Auswahl. Tests zu AC-5 bis AC-7. Sicherheitsprüfung.
4. **„Für dich“:** Hinweis zum ersten Ziel mit nächstem Schritt. Datenschutzerklärung ergänzen.

## 12. Spätere Erweiterungen (nicht Teil dieser Stufe)

- **Stufe C:** „war dabei“ bei einem Event (nur mit Konto) kann einen verknüpften Schritt automatisch abhaken und gibt XP. Dafür bekommt ein Schritt optional einen Verweis auf ein Event; dort kommt auch der Bonus in der Rangfolge wieder, dann mit echter Grundlage.
- **KI-Auswertung auf unserer Seite** (offen in der Vision): kann dieselben Schritte vorschlagen und die Lücke zum Ziel beurteilen.

## 13. Entscheidungen zu den früheren offenen Fragen (2026-12-14)

1. **Vier Stufen nach Anteil:** so übernommen.
2. **Ideen als Starthilfe:** ja, wie ein kleines Tutorial. Redaktionell, je Zielart drei, nur auf Wunsch übernommen.
3. **Hauptziel:** ja. Umsetzung ohne neues Feld: Das Hauptziel steht an erster Stelle der Zielliste.

Offen bleibt nur: Wortlaut der Ideen je Zielart; er entsteht mit Schritt 2 und wird im PR gezeigt.
