# Spec: Ziele und Stand (Vision Stufe B)

- **Status:** Approved
- **Approved:** 2026-12-14 (offene Fragen mit den Vorschlägen der Spec beantwortet, Anpassung nach ersten Rückmeldungen)
- **Version:** 0.1
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-14
- **Baut auf:** `docs/vision.md` (Stufe B), `2026-12-11-profil-v2.md` (Ziele, Fähigkeiten, Erfahrung), `2026-11-07-fuer-dich.md` (Passung, Merkliste)
- **Sicherheitsvorgabe:** Alles wird im Browser aus dem vorhandenen Profil berechnet. Es entstehen keine neuen Daten auf dem Server und keine neuen Eingaben mit Personenbezug. Eine Sicherheitsprüfung ist trotzdem Teil der Abnahme (Abschnitt 10).

## 1. Business Case: Nutzen für die Person

### Das Problem

Wer als Student Kontakte und Chancen sucht, steht vor drei Schwierigkeiten:

1. **Zu viel Auswahl, keine Richtung.** Es gibt Dutzende Events pro Woche. Ohne klares Ziel wirkt jedes gleich wichtig, und man geht entweder zu allem oder zu nichts.
2. **Unklar, was fehlt.** „Ich will ins Consulting“ ist ein Ziel, aber kein Plan. Man weiß nicht, ob man schon bewerbungsreif ist, was noch fehlt und womit man anfangen soll.
3. **Das Profil lohnt sich nicht sichtbar.** Wer Studium, Erfahrung und Fähigkeiten einträgt, bekommt heute bessere Empfehlungen, aber keine Antwort auf die Frage „Wo stehe ich?“. Der Aufwand fühlt sich einmalig an, nicht wie ein Werkzeug.

### Was Stufe B daran ändert

Aus dem, was man ohnehin im Profil eingetragen hat, entsteht je Ziel ein **Stand**: eine kurze Liste von Bausteinen, die zu diesem Ziel gehören, und die Anzeige, welche davon schon da sind. Daraus folgt immer **genau ein nächster Schritt**.

| Frage der Person | Antwort durch Stufe B | Nutzen |
|---|---|---|
| Wo stehe ich bei meinem Ziel? | Stand in vier Stufen mit sichtbaren Bausteinen | Orientierung statt Bauchgefühl |
| Was soll ich als Nächstes tun? | Ein konkreter nächster Schritt, mit einem Klick erreichbar | Weniger Entscheidungsmüdigkeit, schneller Start |
| Welche Events helfen mir wirklich? | „Für dich“ zeigt zuerst, was einen fehlenden Baustein füllt | Weniger Zeit mit unpassenden Events |
| Lohnt sich mein Profil? | Jede neue Angabe verschiebt sichtbar den Stand | Grund, das Profil aktuell zu halten |
| Komme ich voran? | Der Stand wächst mit Profil und Merkliste, später mit Teilnahmen (Stufe C) | Motivation durch sichtbaren Fortschritt |

### Wem es am meisten hilft

- **Erstsemester ohne Erfahrung:** sehen, dass „Start“ normal ist, und bekommen einen ersten, kleinen Schritt statt einer Wand aus Anforderungen.
- **Fortgeschrittene vor der Bewerbungsphase:** sehen die letzte Lücke vor „bereit“.
- **Wechsler und Unentschlossene:** können Ziele vergleichen, ohne sich festzulegen (bis zu drei Ziele).

### Woran wir merken, dass es wirkt

Ohne Tracking einzelner Personen; zunächst qualitativ und über die bestehende, anonyme Statistik:

- Mehr Profile mit mindestens einem Ziel (Anteil der aktiven Profile).
- Nutzer, die nach dem CV-Import mindestens ein Ziel setzen.
- Rückmeldung von Testnutzern: „Ich wusste danach, was ich als Nächstes tue“ (Ja/Nein, 5 Personen genügen für eine erste Richtung).

Neue Zähler, die über die vorhandene anonyme Statistik hinausgehen, brauchen vorab eine Datenschutzprüfung und stehen nicht in diesem Scope.

### Risiken für die Person und Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| Scheingenauigkeit („Level 3 von 4“ wirkt wie ein Urteil über die Person) | Der Stand beschreibt **Vorbereitung**, nicht Wert. Wortwahl: „Vorbereitung“, nie „Bewertung“. Die Bausteine sind sichtbar und nachvollziehbar, keine versteckte Formel. |
| Demotivation bei niedrigem Stand | Der Start („Deckblatt-Autor“) gilt als Normalzustand; der erste Baustein ist immer klein und sofort machbar. Kein roter Balken, keine Warnung. |
| Druck durch Vergleich | Kein Vergleich mit anderen, kein Leaderboard in dieser Stufe (das ist Stufe F und bleibt freiwillig). |
| Falsche Erkennung (CV-Import ist Beta) | Der Stand rechnet nur mit dem, was die Person bestätigt gespeichert hat. Fehlt ein Baustein wegen eines Erkennungsfehlers, korrigiert man ihn im Profil, der Stand folgt sofort. |

## 2. Leitplanken

- **Alles lokal.** Der Stand wird bei jedem Anzeigen aus Profil und Merkliste berechnet und nicht gespeichert. Es gibt kein neues Datenfeld im Profil und keinen neuen Serverweg.
- **Erklärbar vor genau.** Jeder Baustein hat einen Satz, der sagt, was er prüft. Keine Punkte, keine Prozentwerte.
- **Genau ein nächster Schritt.** Nicht eine Liste von Aufgaben.
- **Ohne Konto voll nutzbar.** Wie das ganze Profil.
- **Nichts wird erfunden.** Ein Baustein gilt nur als erfüllt, wenn er aus einer gespeicherten Angabe folgt.
- **Führen, nicht erklären** (Grundsatz aus der Nutzerführung): wenig Text, Hauptaktion sofort erreichbar, Details eingeklappt, mobil zuerst.

## 3. Scope

- Je Ziel ein **Stand in vier Stufen** mit Bausteinen (Abschnitt 5)
- **Nächster Schritt** je Ziel mit Sprung an die richtige Stelle (Abschnitt 6)
- Anzeige in der Karte „Ziele“ auf `/profil` und als schmaler Hinweis oben in „Für dich“
- „Für dich“ bevorzugt Events, die den nächsten Baustein füllen (Abschnitt 7)
- Spec-Tests und Browser-Tests

## 4. Non-Goals

- Keine XP, keine Teilnahme-Bestätigung (Stufe C). **XP gibt es nur mit Konto** (Entscheidung 2026-12-14): Der Stand aus dieser Stufe bleibt ohne Konto nutzbar, XP und Verlauf brauchen dauerhafte Speicherung und sind der Grund, ein Konto anzulegen. Bausteine daraus kommen erst mit Stufe C dazu.
- Kein Vergleich mit anderen, kein Leaderboard, keine öffentliche Anzeige (Stufen E und F)
- Keine KI-Bewertung, keine Gehalts- oder Chancenprognose
- Keine neuen Pflichtfelder; Ziele bleiben freiwillig
- Kein neuer Menüpunkt; der Stand lebt in „Profil“ und „Für dich“
- Keine Speicherung des Stands auf dem Server

## 5. Das Stand-Modell

### Vier Stufen

| Stufe | Name | Bedeutung |
|---|---|---|
| 1 | Deckblatt-Autor | Ziel gesetzt, noch kein Baustein erfüllt |
| 2 | Folienschmied | 1 bis 2 Bausteine erfüllt |
| 3 | Storyline-Stratege | 3 bis 4 Bausteine erfüllt |
| 4 | Dirigent der Decks | alle Bausteine erfüllt |

Die Stufe folgt aus der Zahl erfüllter Bausteine; der Balken hat vier Segmente. Es gibt je Ziel **fünf Bausteine**; die Schwellen gelten für fünf.

### Bausteine

Zwei Bausteine gelten für jedes Ziel, drei hängen von der Art des Ziels ab. Ein Ziel ohne Bereich (`field`) kann den Bereichs-Baustein nicht erfüllen und zeigt genau diesen als nächsten Schritt: „Bereich festlegen“.

**Für alle Ziele:**

| Baustein | Erfüllt, wenn |
|---|---|
| Bereich gewählt | Das Ziel hat einen Bereich (`field`) |
| Ausbildung angegeben | Mindestens ein Studiengang im Profil |

**Je Zielart:**

| Zielart | Baustein 3 | Baustein 4 | Baustein 5 |
|---|---|---|---|
| Praktikum finden | Eine Station im Bereich (Rolle, Firma oder Schlagwort passt) | Mindestens zwei Fähigkeiten im Bereich | Mindestens ein Event im Bereich vorgemerkt |
| Werkstudentenstelle | wie Praktikum finden | wie Praktikum finden | wie Praktikum finden |
| Berufseinstieg | Eine Station im Bereich | Mindestens drei Fähigkeiten im Bereich | Eine Sprache mit Niveau B2 oder höher |
| Netzwerk aufbauen | Mindestens ein Event im Bereich vorgemerkt | Mindestens drei Events vorgemerkt | Eine Ehrenamts- oder Projektstation im Profil |
| Fähigkeit lernen | Mindestens eine Fähigkeit im Bereich | Eine Fähigkeit mit Niveau | Mindestens ein Workshop- oder Bildungs-Event vorgemerkt |
| Gründen | Eine Projekt- oder Ehrenamtsstation | Mindestens ein Start-up-Event vorgemerkt | Mindestens zwei Fähigkeiten im Bereich |
| Sonstiges | Mindestens eine Fähigkeit | Mindestens eine Station | Mindestens ein Event im Bereich vorgemerkt |

„Im Bereich“ heißt: Der Begriff passt über die bestehende Synonym- und Wortstamm-Suche (`matchTerm`) auf Rolle, Firma, Schlagwort, Fähigkeit oder Eventtitel, -tag oder -kategorie. „Vorgemerkt“ heißt: das Event steht in der Merkliste.

Die genaue Tabelle ist ein **Vorschlag zum Streichen und Ändern**. Sie steht bewusst als Daten in einer Datei (`goalStand.js`), damit Änderungen keine Logikänderung brauchen.

### Spätere Erweiterung

Mit Stufe C (Teilnahme) wird je Zielart ein Baustein „war bei einem Event im Bereich dabei“ ergänzt. Dann ändern sich die Schwellen auf eine Quote erfüllter Bausteine. Das Modell ist darauf ausgelegt: Die Stufe berechnet sich aus Anteil erfüllter Bausteine, nicht aus festen Zahlen.

## 6. Oberfläche (mobil zuerst)

**Karte „Ziele“ auf `/profil`**, je Ziel eine Zeile:

```
Praktikum finden · Consulting          Folienschmied
[■■□□]                    Nächster Schritt: Fähigkeit hinzufügen ›
```

- Vier Segmente, Stufenname rechts, darunter **ein** nächster Schritt als Link.
- Der nächste Schritt springt dorthin, wo er erledigt wird: Karte „Fähigkeiten“ öffnet sich, oder „Für dich“ zeigt passende Events.
- Antippen der Zeile klappt eine kurze Liste der fünf Bausteine auf (erfüllt mit Haken, offene ohne). Standardmäßig eingeklappt.
- Bei Stufe „Dirigent der Decks“ steht statt des nächsten Schritts: „Alles da. Schau dir passende Events an ›“.

**„Für dich“:** Über der Liste ein schmaler Hinweis zum ersten Ziel: „Dein Ziel: Praktikum finden. Nächster Schritt: Fähigkeit hinzufügen ›“. Einklappbar, ein Zeile hoch. Ohne Ziel: ein Link „Ziel setzen“ statt des Hinweises.

**Kein Ziel gesetzt:** Die Karte „Ziele“ bleibt wie heute (Hinzufügen-Button). Nach dem CV-Import steht dort als Hauptaktion „Ziel setzen“, weil sich daraus der Stand ergibt.

## 7. Wirkung auf „Für dich“

Wenn ein Baustein offen ist, der von einem Event erfüllt werden kann (Events im Bereich vorgemerkt, Start-up-Event, Workshop-Event), bekommt ein passendes Event in der Rangfolge einen **kleinen Bonus** (Gewicht 10 von aktuell 40 bis 20 für die anderen Teile) und den Grund „hilft bei deinem Ziel: …“. Der Bonus verdrängt keine starken Treffer aus Kategorie und Schlagwort; er sortiert nur gleich starke Events. Ohne Ziel oder mit „Dirigent der Decks“ ändert sich die Rangfolge nicht.

## 8. Akzeptanzkriterien

- **AC-1:** Je Ziel zeigt die Karte „Ziele“ vier Segmente, den Stufennamen und genau einen nächsten Schritt.
- **AC-2:** Ein Ziel ohne Bereich hat als nächsten Schritt „Bereich festlegen“ und höchstens Stufe 2.
- **AC-3:** Die Stufe folgt aus der Zahl erfüllter Bausteine: 0 = Deckblatt-Autor, 1 bis 2 = Folienschmied, 3 bis 4 = Storyline-Stratege, 5 = Dirigent der Decks.
- **AC-4:** Jeder Baustein wird nur aus gespeicherten Profilangaben und der Merkliste abgeleitet; ein leeres Profil erfüllt keinen Baustein.
- **AC-5:** „Im Bereich“ erkennt Synonyme und Wortstämme wie die Event-Passung (z. B. „Beratung“ passt zu „Consulting“).
- **AC-6:** Eine geänderte Angabe im Profil oder in der Merkliste ändert den Stand sofort, ohne erneutes Laden.
- **AC-7:** Der Link des nächsten Schritts führt zur passenden Karte (sie ist geöffnet) oder zu „Für dich“.
- **AC-8:** Die Bausteinliste ist standardmäßig eingeklappt und zeigt erfüllte und offene Bausteine mit Beschriftung.
- **AC-9:** „Für dich“ zeigt über der Liste einen einzeiligen, einklappbaren Hinweis zum ersten Ziel, ohne Ziel einen Link „Ziel setzen“.
- **AC-10:** Events, die einen offenen Baustein füllen, rangieren bei gleichem Wert vor anderen und nennen den Grund; stärkere Treffer in Kategorie und Schlagwort bleiben davor.
- **AC-11:** Der Stand wird nirgends gespeichert und löst keine Serveranfrage aus.
- **AC-12:** Mit Tastatur bedienbar; der Fortschritt hat eine Textalternative („Stufe 2 von 4: Folienschmied“); Farbe ist nicht der einzige Hinweis.
- **AC-13:** Eine Seite mit drei Zielen und 30 Fähigkeiten rechnet unter 50 ms.
- **AC-14:** Ohne Ziele, ohne Fähigkeiten, mit unvollständigen oder sehr langen Einträgen: kein Fehler, nichts erfunden.

## 9. Umsetzung in Schritten

Jeder Schritt geht einzeln live.

1. **Rechenkern:** `lib/profile/goalStand.js` (Bausteine als Daten, Stufe, nächster Schritt) mit Unit-Tests zu AC-2 bis AC-5, AC-13, AC-14.
2. **Anzeige auf `/profil`:** Segmente, Stufenname, nächster Schritt, eingeklappte Bausteine; Sprung zur Karte. Browser-Tests zu AC-1, AC-6 bis AC-8, AC-12.
3. **„Für dich“:** Hinweis oben und Bonus in der Rangfolge. Tests zu AC-9, AC-10.
4. **Feinschliff nach Nutzung:** Bausteine und Schwellen anhand erster Rückmeldungen anpassen (nur Daten).

## 10. Sicherheit und Datenschutz

- Keine neuen Daten, keine neuen Endpunkte, keine neue Speicherung. Der Stand ist eine reine Berechnung auf bereits gespeicherten Angaben.
- Texte aus Profil und Events werden nur als Text angezeigt (kein HTML), wie bisher.
- Eingaben bleiben durch die bestehenden Grenzen (`LIMITS`) beschränkt; die Rechnung hat eine feste Obergrenze (3 Ziele, 30 Fähigkeiten, 15 Stationen).
- Vor dem Merge von Schritt 2 und 3 läuft die übliche Prüfung (Bedrohungsmodell, Messung der Rechenzeit, Eingaberandfälle).
- Die Datenschutzerklärung braucht keine Änderung, solange nichts neu gespeichert oder übertragen wird; das wird bei Schritt 2 gegengeprüft.

## 11. Offene Fragen

1. **Bausteine und Schwellen** (Abschnitt 5) stimmen so? Das ist der inhaltlich wichtigste Punkt und der erste, den wir mit echten Nutzern prüfen.
2. ~~Namen der vier Stufen~~ Entschieden 2026-12-14: Deckblatt-Autor, Folienschmied, Storyline-Stratege, Dirigent der Decks (leicht ironisch, Beratungsbezug). Die Namen gelten nur für den Stand, nicht für XP.
3. **Bonus in „Für dich“** (Abschnitt 7) schon in dieser Stufe, oder erst nachdem die Anzeige Rückmeldung bekommen hat?
4. **Mehrere Ziele:** Genügt der Hinweis in „Für dich“ zum ersten Ziel, oder soll die Person das Ziel wählen können?
