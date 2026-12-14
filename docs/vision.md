# Vision: Student Hub als Netzwerk-Assistent

- **Status:** Entwurf
- **Autor:** Laurenz Polanski (mit Claude)
- **Erstellt:** 2026-12-11
- **Zweck:** Leitbild für alle folgenden Specs. Jede neue Funktion bekommt weiter eine eigene Spec in `docs/specs/`; dieses Dokument sagt, wohin sie zusammen führen und welche Regeln für alle gelten.

## 1. Ein Satz

Der Student Hub wird der **zentrale Anlaufpunkt für alles rund ums Netzwerken von Studierenden in Deutschland**: ein persönlicher Assistent, der weiß, wer man ist und wohin man will, und der dazu passende Events, Menschen, Projekte und Jobs zeigt. Was man dabei tut, macht das eigene Profil glaubwürdiger.

## 2. Zwei Grundregeln

1. **Der Kern trägt allein.** Rund 80 % der Funktionen bringen schon dann Nutzen, wenn nur eine einzige Person die Plattform nutzt. Alles, was andere Nutzer braucht, kommt obendrauf und darf den Kern nie voraussetzen.
2. **Einfach vor vollständig.** Wenige, klare Bereiche, mehr Logik im Hintergrund statt mehr Bedienelemente. Eine neue Funktion muss sich in einen bestehenden Bereich einfügen, bevor sie einen eigenen bekommt.

Dazu gilt weiter: **Sicherheit und Datenschutz vor Funktionsumfang** (siehe Konten-Spec), und **privat ist Standard**.

## 3. Zielgruppe

Studierende, deutschlandweit. Events, Jobs und Projekte mit Ortsbezug, Filter nach Stadt und Umkreis.

## 4. Drei Schichten

### Schicht 1: Kern (Nutzen schon für eine Person)

| Funktion | Kurz |
|---|---|
| **Profil** | Standardisiertes Profil mit Interessen, Zielen und Stand. Wird aus dem hochgeladenen CV **regelbasiert vorausgefüllt** (ohne KI auf unserer Seite), danach selbst ergänzt. Optional: Wir stellen einen **Prompt** bereit, mit dem man das Profil mit der eigenen KI ausfüllt und das Ergebnis einfügt. Der CV bleibt als Quelle hinterlegt. |
| **Ziele und Level** | Je Ziel eine Liste eigener Schritte (von Hand oder per Prompt für die eigene KI). Der Fortschritt ist der Anteil abgehakter Schritte, später kommt belegte Teilnahme (Events, Projekte) dazu. Profilangaben allein zählen nicht als Fortschritt. |
| **Event-Passung** | „Für dich“ wird mit jedem Profildetail treffsicherer. Ausbau statt neuer Seite. |
| **Teilnahme und Statistik** | Zusage zu Events festhalten, nach dem Event „war dabei“ bestätigen, optional mit Nachweis (siehe Abschnitt 6). Eigene Statistik: Anzahl Events, XP, Level, Themen. |
| **Job-Passung** | Jobs werden mit dem Profil abgeglichen. |

### Schicht 2: Netzwerk (wird mit jedem Nutzer wertvoller)

- **Wer ist dabei:** Teilnahme an Events für andere Mitglieder sichtbar, nur mit Einwilligung.
- **Vernetzen:** Zwei Personen bestätigen gegenseitig, dass sie sich kennen. Beide bekommen XP. Das fördert ein vertrauensbasiertes Netzwerk statt bloßem Kontakte-Sammeln.
- **Leaderboard:** freiwillig, nur für öffentliche Profile.
- **Teilnahme gegenseitig bestätigen:** Wer beim selben Event war, kann die Teilnahme anderer bestätigen; das zählt mehr als die eigene Angabe.

### Schicht 3: Zusammenarbeit und Vertrauen (braucht eine kritische Masse)

- **Projekte:** posten, mitmachen, abschließen. Teilnahme und Abschluss bringen XP. Auch gemeinsame Event-Besuche verabreden ist später möglich.
- **Empfehlungen:** im Stil von LinkedIn, **nur nach einem gemeinsam abgeschlossenen Projekt**, keine Sterne. Die empfohlene Person gibt jede Empfehlung frei, bevor sie sichtbar wird.
- **Jobs mit Erfahrung:** Neben dem CV zählen XP, Projekte und Empfehlungen als Signal.
- **Geschützte Ressourcen:** Mit Punkten freischalten (z. B. exklusive Events, Vorlagen, Kontakte). Bezahlen mit Geld als spätere Option zur Monetarisierung, noch offen.

## 5. Oberfläche: drei Bereiche

| Bereich | Inhalt |
|---|---|
| **Entdecken** | Ein Feed für Events, Jobs und später Projekte, nach Passung sortiert, mit Filtern. |
| **Ich** | Profil, Ziele und Level, Statistik, Merkliste, eigene Zusagen. |
| **Netzwerk** | Kontakte, Projekte, Empfehlungen (erst ab Schicht 2 sichtbar). |

Die genaue Aufteilung wird weiter ausgearbeitet, bevor wir die Navigation umbauen.

## 6. XP und Nachweise

- **Grundhaltung:** vertrauensbasiert und positiv. Wir gehen davon aus, dass niemand betrügt, und bauen keine Kontrolle, die ehrliche Nutzer stört.
- **XP gibt es nur mit Konto** (Entscheidung 2026-12-14). Der Stand je Ziel (Stufe B) bleibt ohne Konto nutzbar; XP, Verlauf und Statistik sind der Grund, ein Konto anzulegen.
- **Zusage** („ich gehe hin“) bringt **keine XP**. XP gibt es erst nach dem Event mit „war dabei“.
- **Gewichtung:** eigene Angabe < eigene Angabe mit Nachweis < von einem anderen Teilnehmer bestätigt.
- **Nachweise (Ticket, Zusage-Mail):** Zunächst als **Textreferenz** (z. B. „Zusage per Mail vom …“), kein Datei-Upload. Begründung: Solange niemand Nachweise prüft, beweist ein Screenshot nichts, birgt aber Risiken. Tickets enthalten Namen, Bestellnummern und oft einen gültigen QR-Code, also personenbezogene und missbrauchbare Daten. Ein Upload kommt erst, wenn es einen Prüfprozess gibt, dann mit Schwärzungshinweis, Bildprüfung, Verschlüsselung und automatischer Löschung nach der Prüfung.
- **Kein QR-Check-in** am Event.
- **XP aus Vernetzen und Projekten** gibt es nur bei Bestätigung durch beide Seiten.

## 7. Sichtbarkeit und Datenschutz

- **Alles privat als Standard.** Beim ersten Login fragt die Plattform einmal, ob man das Profil veröffentlichen möchte. Später jederzeit in „Ich“ änderbar, getrennt nach Profil, Teilnahmen und Leaderboard.
- CV und Profildaten liegen auf dem Server verschlüsselt und sind exportierbar und löschbar. Stand 2026-12-11 ist auf dem Server nur die E-Mail-Adresse verschlüsselt; Merkliste und Profil im Konto liegen im Klartext. Das wird mit Stufe A nachgezogen.
- Keine KI-Verarbeitung auf unserer Seite, bis das eigens entschieden ist (eigener Auftragsverarbeiter, AVV, Bedrohungsmodell).
- Jede Stufe mit Konten- oder Sozialbezug durchläuft vor dem Merge beide Sicherheitsprüfungen.

## 8. Roadmap in Stufen

Jede Stufe geht einzeln live und bringt für sich Nutzen.

| Stufe | Inhalt | Schicht |
|---|---|---|
| A | Profil v2: strukturierte Felder (Interessen, Ziele, Stand), regelbasierter CV-Import, Prompt zum Selbstausfüllen (umgesetzt) | 1 |
| B | Ziele mit eigenen Schritten und Fortschritt (Spec 2026-12-14-ziele-level) (umgesetzt) | 1 |
| C | Zusage und „war dabei“, XP, persönliche Statistik (umgesetzt) | 1 |
| D | Navigation auf drei Bereiche umbauen (umgesetzt: Entdecken und Ich, Netzwerk ab Stufe E) | 1 |
| E | Sichtbarkeit (Abfrage beim Login), öffentliches Profil, „wer ist dabei“, gegenseitige Teilnahme-Bestätigung (umgesetzt) | 2 |
| F | Vernetzen mit gegenseitiger Bestätigung, Leaderboard (umgesetzt) | 2 |
| G | Projekte (posten, mitmachen, abschließen), Empfehlungen (umgesetzt) | 3 |
| H | Job-Passung mit XP, Projekten und Empfehlungen (umgesetzt) | 3 |
| I | Geschützte Ressourcen (umgesetzt), später Monetarisierung | 3 |

Die Konten-Spec nennt als Stufe 3 einen Check-in per Code oder QR. Das ist durch Abschnitt 6 ersetzt.

## 9. Offen

- Genaue Aufteilung der drei Bereiche und Startseite
- XP-Werte und Level-Grenzen
- Was genau geschützte Ressourcen sind, und ob und wie mit Geld bezahlt werden kann
- Ob und wann Zugangscodes für deutschlandweite Öffnung wegfallen
- Ob und wann eine KI-gestützte CV-Auswertung kommt
