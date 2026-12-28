# Konzept: App und Onboarding radikal vereinfachen

- **Status:** Entwurf zur Freigabe, reines Konzept, kein Code
- **Datum:** 2026-12-28
- **Ziel:** Onboarding in unter 60 Sekunden, wenige Seiten, jede Aktion in höchstens 2 Tipps, spürbar schnell
- **Bezug:** `docs/vision.md`, `2026-12-14-navigation.md`, `2026-12-15-netzwerk-zielbild.md`. Leitplanken bleiben: Kern trägt ohne Netzwerk, privat ist Standard, Zugangscode bleibt der Weg auf die Plattform, kein Chat, keine KI.

## 1. Ist-Zustand (aus dem Code von `main`)

| Bereich | Heute |
|---|---|
| Hauptmenü | 3 Punkte: Entdecken, Netzwerk, Ich |
| Reiter darunter | Entdecken **6** (Für dich, Events, Jobs, Materialien, Event hinzufügen, Stelle einreichen), Ich bis zu **6** (Profil, Merkliste, Zusagen, Statistik, Sichtbarkeit, Konto), Netzwerk **3** (Kontakte, Projekte, Empfehlungen) |
| Unterseiten | Rangliste, Import, Einladung, Anleitung (396 Zeilen), Mitgliedsprofil, Projektdetail, Materialdetail, Jobdetail, Check |
| Gesamt | rund **30 Adressen**, 15 Reiter, 2 Ebenen Navigation |
| Anmelden | Formular mit E-Mail, Zugangscode, 2 Häkchen, dann 8-stelliger Code, dann Weiterleitung auf „Mein Konto“ (nicht dahin, wo es Nutzen gibt) |
| Nach dem Login | Ein Banner „Soll dich jemand sehen?“ mit Umweg über eine eigene Seite, dazu Profil leer, Netzwerk leer |
| Kontakte-Seite | 6 gestapelte Abschnitte (Bitten, Vorstellungen, Anfragen, offen, Vorschläge, Vernetzt) |

Kernproblem: Die Struktur bildet unsere **Technik und Stufen** (E bis J8) ab, nicht die **Absichten** der Nutzer. Jede Stufe hat einen Reiter oder eine Seite dazubekommen.

## 2. Leitbild (ChatGPT, Linear, Notion, Arc)

1. **Eine Hauptfläche, alles andere ist ein Überlagerungsfenster.** Details, Filter, Einstellungen und „Hinzufügen“ öffnen als Seitenpanel (Desktop) oder Bottom-Sheet (Handy), die Hauptfläche bleibt stehen. Kein Seitenwechsel, kein Zurück-Suchen.
2. **Wert zuerst, Fragen später.** Erst Treffer zeigen, dann fragen („Just-in-time“). Sichtbarkeit, LinkedIn, Import und Ziele werden gefragt, wenn man sie braucht.
3. **Eine Suche für alles** (Taste `/` oder `Strg+K`, auf dem Handy die Lupe oben): Events, Jobs, Materialien, Kontakte, Aktionen („Event hinzufügen“, „Einladen“).
4. **Ein Plus für alles Neue.** Event, Stelle, Projekt, Einladung. Vier Reiter und zwei Hauptknöpfe fallen weg.
5. **Standardwerte statt Einstellungen.** Jede Frage, die wir sinnvoll vorbelegen können, wird nicht gestellt.
6. **Icons mit festem Platz**, wie in den Vorlieben festgehalten: Aktionen als Icon-Knöpfe in fester Spalte, nie direkt hinter Text.
7. **Fühlbar schnell:** sofort reagieren (optimistisch), nie leere Seite (Skeletons), nichts neu laden, was schon da ist.

## 3. Onboarding in 60 Sekunden

Heute: Formular, Code, Kontoseite, Banner, leeres Profil. Zukunft: **drei Bildschirme, ein Ziel: „Für dich“ mit echten Treffern.**

| Zeit | Bildschirm | Was passiert |
|---|---|---|
| 0:00 | **1 · Los geht’s** | Link mit `?code=` füllt den Zugangscode vor. Zu sehen: E-Mail, Code (nur falls nicht aus Link), ein Knopf **Weiter**. Beide Häkchen werden zu **einem** Satz unter dem Knopf („Mit Weiter akzeptierst du Nutzungsregeln und Datenschutz und bist mindestens 16“), Zustimmung wird mit Zeitstempel gespeichert wie heute. Ohne Link: Code als einziges zusätzliches Feld |
| 0:15 | **2 · Code aus der E-Mail** | 8 Felder, `autocomplete="one-time-code"`, Einfügen verteilt die Ziffern, **sendet automatisch bei der 8. Ziffer**. „Angemeldet bleiben“ ist Standard an und kein Feld mehr |
| 0:25 | **3 · Was interessiert dich?** | Eine Seite, nur Antippen: Interessen als Chips (Kategorien, 1 bis 5), Studienphase (4 Chips), Stadt (optional, Vorschlag aus Ortsfilter). **Überspringen** gleichwertig sichtbar. Gespeichert wird im bestehenden Profil, nichts Neues |
| 0:45 | **Für dich** | Sofort personalisierte Karten, oben eine schmale Zeile „Profil 30 % · Ziel setzen“ als einziger Hinweis. Kein Banner, kein Dialog |

**Danach, nur im Moment des Bedarfs (je einmal, als kleine Karte im Feed, nie als Sperre):**

| Auslöser | Frage |
|---|---|
| Erste Zusage oder Merkung | „Bei Zusagen sieht dich niemand. Willst du dich sichtbar machen?“ (Sichtbarkeit, Standard weiter privat) |
| Nach 1 Woche oder 3 Zusagen | „Kontakte zu anderen Teilnehmenden?“ führt in Netzwerk |
| Netzwerk leer | Drei Kacheln: QR zeigen · LinkedIn-Export importieren · Vorschläge ansehen |
| Profil unter 50 % und 3. Besuch | „Lebenslauf einlesen“ (bestehender Importer) |

Ergebnis: 2 Eingaben (E-Mail, Code) plus 8 Ziffern plus 3 bis 5 Tipps. Heute sind es etwa doppelt so viele Felder und Seiten.

## 4. Neue Struktur: 4 Ziele, 1 Ebene

**Hauptmenü** (Desktop: Kopfzeile links/oben, Handy: **untere Leiste** mit Icons und kurzem Text):

| Ziel | Inhalt | Ersetzt |
|---|---|---|
| **Für dich** | Feed mit Chips Alle · Events · Jobs · Materialien, Suche oben, Filter als Sheet | Entdecken mit 6 Reitern, Events, Jobs, Materialien als eigene Seiten |
| **Gemerkt** | Zwei Chips: Gemerkt · Zugesagt, mit Zähler. Zusagen mit Kalender-Export | Merkliste, Zusagen |
| **Netzwerk** | Eine Seite, siehe unten | Kontakte, Projekte, Empfehlungen, Rangliste, Import, Einladung |
| **Ich** | Profil mit Fortschritt, Level, Statistik als Kopfkachel. Zahnrad öffnet **Einstellungen-Sheet** (Sichtbarkeit, Konto, LinkedIn, Daten, Abmelden) | Profil, Statistik, Sichtbarkeit, Konto, Anmelden-Reiter |

**Oben rechts:** `🔍` Suche, `＋` Neues (Event, Stelle, Projekt, Einladen), `?` Hilfe. Ohne Konto: statt „Gemerkt/Netzwerk“ nur Für dich und Ich (Anmelden), wie die Vision verlangt.

**Detailansichten** (Event, Job, Material, Mitglied, Projekt): auf Desktop **Seitenpanel rechts** über der Liste, auf dem Handy Vollbild-Sheet mit Wischen zum Schließen. Jede hat weiter eine eigene Adresse für Teilen und Zurück-Taste.

**Zahlen:** 3 Menüpunkte mit 15 Reitern und rund 30 Adressen werden zu **4 Menüpunkten, 0 Reitern, rund 6 Hauptseiten** (Für dich, Gemerkt, Netzwerk, Ich, Anmelden, Rechtliches). Alte Adressen leiten weiter, nichts bricht.

### Netzwerk als eine Seite

```
Netzwerk                                  [QR]  [＋ Kontakt]
┌ 2 Anfragen · 1 Vorstellung ─────────── ✓ ✗ ┐   ← nur wenn etwas offen ist, sonst weg
[ Kontakte ] [ Projekte ] [ Rangliste ]         ← Umschalter, kein Reiter
Suche in deinen Kontakten
 Anna K.   Level 3 · gemeinsames Event          ⋯   ← feste Aktionsspalte
 Ben R.    ...
Du kennst vielleicht  (3 Karten, horizontal)
```

- **Anfragen und Vorstellungen** stehen als schmale Leiste oben, mit Annehmen/Ablehnen als Icons. Vier der sechs Abschnitte verschwinden.
- **„＋ Kontakt“** öffnet ein Sheet: QR zeigen, Link kopieren, Import, Vorschläge. Die Anleitung ist im Sheet Schritt für Schritt eingebaut, nicht mehr eine eigene 400-Zeilen-Seite.
- **Empfehlungen** wandern in Kontakt- und Projektkarten („Empfohlen von …“), nicht mehr eigener Bereich.
- **Leerer Zustand** (0 Kontakte) zeigt drei große Kacheln statt Listenköpfe.

## 5. Weitere Vereinfachungen

| Thema | Änderung |
|---|---|
| Filter | Ein Knopf „Filter“ mit Zähler, öffnet Sheet. Häufige Filter (Ort, Zeitraum) als Chips sichtbar, Rest im Sheet |
| Einreichen | Ein Feld „Link einfügen“ im Plus-Menü, alles weitere nur bei Bedarf (heute 3 Wege nebeneinander) |
| Sichtbarkeit | Ein Schalter mit Namensfeld im Einstellungen-Sheet statt Seite und Banner |
| Check | Bleibt, aber als Karte im Feed und Schritt im Profil, nicht eigener Menüpunkt |
| Anleitung | Ersetzt durch Hilfe-Sheet mit 5 Kurzantworten und Hinweisen in leeren Zuständen |
| Konto-Seite | Aufgeteilt: Einstellungen-Sheet für Alltag, „Daten und Löschen“ als zweite Ebene dort |
| Texte | Kürzer, du-Form durchgehend (Anmelden mischt heute Sie und du), ein Satz je Hinweis |
| Admin | Unverändert, bleibt im Footer |

## 6. Schnell fühlen (messbar)

- **Persistente Hülle:** Kopf und untere Leiste bleiben stehen, nur der Inhalt wechselt, mit View Transitions (kurze Überblendung, 150 ms).
- **Skeletons statt „Lädt …“**, Listen zeigen den letzten Stand sofort und aktualisieren im Hintergrund (stale-while-revalidate).
- **Optimistisch:** Merken, Zusagen, Anfrage annehmen, Notiz speichern reagieren sofort, Fehler rollen zurück mit Hinweis.
- **Vorladen:** Beim Berühren/Hovern eines Eintrags Detaildaten holen, beim Start Für dich und Netzwerk-Daten parallel.
- **Bundle teilen:** Check, Admin, Import und QR nur bei Bedarf laden (Check ist schon lazy).
- **Ziele:** erste Inhalte unter 1,5 s (4G), Interaktion unter 100 ms gefühlt, Onboarding unter 60 s, Weg bis „Event zugesagt“ höchstens 3 Tipps. Heutige Werte sind **nicht gemessen** und werden in Stufe 0 erhoben.

## 7. Umsetzung in kleinen PRs

Jede Stufe geht einzeln live, mit Screenshots Desktop und Handy, grüner CI, Rückfrage vor Push und Merge.

| Stufe | Inhalt | Risiko |
|---|---|---|
| **0 · Messen** | Trichter-Ereignisse (Start Anmelden, Code, Profil gespeichert, erste Zusage) im vorhandenen Statistik-Dashboard, Baseline für Zeit und Abbruch | gering |
| **1 · Onboarding Express** | Anmelden auf 1 Formular, Auto-Senden des Codes, Interessen-Schritt, Landung auf Für dich, Banner → Karten im Feed | mittel (Anmeldefluss, E2E anpassen) |
| **2 · Navigation** | 4 Ziele, untere Leiste, Gemerkt zusammengeführt, Einstellungen-Sheet, Weiterleitungen alter Adressen | mittel (viele Tests) |
| **3 · Netzwerk eine Seite** | Leiste für Anfragen, ＋ Kontakt-Sheet, Umschalter, Empfehlungen in Karten, Anleitung → Hilfe | mittel |
| **4 · Panels und Suche** | Detail als Seitenpanel/Sheet, globale Suche, Plus-Menü, Filter-Sheet | höher (neue Komponenten) |
| **5 · Tempo** | Vorladen, Skeletons, optimistische Aktionen, Überblendungen | gering |

Stufen 1 und 2 bringen den größten Teil des Gewinns. Reihenfolge so, dass nach jeder Stufe die App stimmig bleibt.

## 8. Entscheidungen für Laurenz

1. **Untere Leiste auf dem Handy** (empfohlen) oder obere Leiste behalten? Empfehlung: unten, Daumenreichweite.
2. **Interessen-Schritt direkt im Onboarding** (empfohlen, bessere erste Treffer) oder komplett überspringen und nur im Feed fragen?
3. **Gemerkt als eigenes Ziel** (empfohlen) oder unter „Ich“ lassen?
4. **Rangliste** als Umschalter im Netzwerk (empfohlen) oder ganz aus der Hauptsicht nehmen und nur im Profil zeigen?
5. **Reihenfolge:** Erst Stufe 1 (Onboarding) allein, damit du den Effekt sofort siehst, oder Stufe 1 und 2 zusammen?

## 9. Was bewusst gleich bleibt

Zugangscode als Zugang, Anmeldung per E-Mail-Code, privat als Standard, Netzwerk nur mit Konto, Kern ohne Netzwerk nutzbar, kein Chat, keine KI, alle bestehenden Adressen bleiben per Weiterleitung gültig, Profil und Merkliste bleiben im Browser mit verschlüsseltem Konto-Sync.

## 10. Ergänzung 2026-12-28: MECE-Struktur und Mockups

Entscheidungen von Laurenz: untere Leiste auf dem Handy ja, Interessen-Schritt im Onboarding ja (Minimal- und Maximalversion), Gemerkt eigenes Ziel (im Mockup prüfen), Netzwerk und gesamte App **überschneidungsfrei und vollständig (MECE)** ordnen. **Onboarding wird erst nach der neuen Struktur gebaut** (Stufe 2 vor Stufe 1).

Ordnungsregel: Inhalte der Plattform → Für dich. Meine Auswahl daraus → Gemerkt. Betrifft andere Menschen → Netzwerk (Personen, Projekte, Rangliste). Betrifft nur mich oder mein Konto → Ich. Etwas Neues anlegen → Plus. Karte: `2026-12-28-vereinfachung-mockups/00-struktur-mece.png`. Mockups: `2026-12-28-vereinfachung-mockups/01` bis `09` (Desktop und mobil).

Neue Reihenfolge der PRs: 0 Messen → 2 Navigation und Struktur → 3 Netzwerk → 1 Onboarding (Minimal als Standard, Maximal als überspringbare Verlängerung) → 4 Panels und Suche → 5 Tempo.

## 11. Ergänzung 2026-12-28: Gestaltung und Tonalität

- **Gestaltung (Stand Mockup 4, bewusst „nicht KI“):** Heller Grundton, Navy als Tinte, **ein** Akzent in warmem Bernstein `#d9822b` (Verwandter des Kupfers, nur für Hinweise und Auswahl). Überschriften in Noto Serif (Brücke zur bisherigen CI und zum Consulting-Ton), Fließtext in einer Groteske. Helle Seitenleiste, aktive Zeile nur grau hinterlegt. Flach: 1-px-Linien statt Schatten, Ecken 6 bis 8 px, Reiter mit Unterstrich, Chips eckig, Treffer-Hinweis als Text mit Punkt statt farbiger Pille, keine Icon-Kacheln, keine Verläufe, keine Großbuchstaben-Labels, keine Farbstreifen am Rand. **Liquid Glass** wie auf der Karte nur dort, wo etwas über Inhalt liegt: Kopfzeile, Sheets, Detailpanel, untere Leiste mobil und Karten-Overlays. Mockup nutzt Inter, für den Bau eine andere Groteske prüfen (z. B. Source Sans 3 oder IBM Plex Sans). Suche und Filter sind im Mockup nur Platzhalter, sie entstehen im Thread „Event-Suche und Filter neu aufbauen“.
- **Haltung:** Value-based Networking auf Vertrauensbasis. Die Oberfläche zeigt Wert statt Werbung: gemeinsame Events, „Warme Wege“ über bekannte Kontakte, gemeinsame Projekte. Keine Verkaufsmechanik, kein Druck, keine Zähler um ihrer selbst willen.
- **Textregeln:** keine rhetorischen Fragen, keine erklärenden Floskeln, jeder Text nennt, was die Person davon hat oder was passiert. Überschriften sind Substantive.

## 12. Prüfung 2026-12-28: Usability und Psychologie

| Befund | Änderung |
|---|---|
| Anfragen-Leiste mit nur ✓ ✗ ohne Namen: man entscheidet blind | Erste Anfrage mit Name und Grund („Eva Sommer, gemeinsames Event“), Rest als „+1 weitere“. Antippen öffnet das Profil. Annehmen und Ablehnen bleiben Icons in fester Spalte |
| Profil-Hinweis ohne Fortschritt | Fortschrittsbalken mit nächstem Schritt und Zeitangabe („Ziel setzen, ca. 20 Sekunden“). Ein sichtbarer Anfang erhöht die Abschlussquote (Zielgradient) |
| Onboarding-Interessen ohne Rückmeldung | Knopf zählt live mit („128 Treffer ansehen“). Sofortiger Nutzen für jeden Tipp, Überspringen bleibt gleichwertig sichtbar |
| Zusagen endet im Nichts | Neben „Zusagen“ ein Kalender-Icon, nach der Zusage erscheint „Zum Kalender“. Konkrete Planung erhöht die Teilnahme (Implementation Intention) |
| Gemerkt ohne Zeitdruck-Info | Ehrliche Fristen an der Karte („Anmeldung bis Fr“, „Frist 10.01.“), Liste nach Datum. Keine künstliche Verknappung |
| „Du kennst vielleicht“ ohne Handlung | „Warme Wege“ mit klarer Aktion: „Vorstellung anfragen“ (über gemeinsamen Kontakt) oder „Vernetzen“. Vertrauen wird weitergegeben, nicht umgangen |
| Trefferflächen zu klein | Aktionsicons mobil 44 × 44 px |
| Rangliste kann Druck erzeugen | Standard bleibt „Kontakte“, Teilnahme freiwillig, eigener Rang nur für einen selbst. Keine Push-Hinweise zu Plätzen |
| Netzwerkpunkt am Menü | Punkt statt Zahl, kein Zähler-Druck |
| Offen | Beschriftung „Zusagen“ vs. „Zugesagt“ im Zustand testen, Leere Zustände (0 Kontakte, 0 Gemerkt) als Mockup ergänzen, Kontrast Bernsteintext auf Weiß prüfen (`#a85d12` ca. 5:1, ok für Fließtext) |
