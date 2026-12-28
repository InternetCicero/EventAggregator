# Spec: Event-Suche und Filter neu aufbauen

- **Status:** In Review
- **Erstellt:** 2026-12-28
- **Ersetzt:** Filterleiste aus `2026-12-05-tag-filter.md` (Verhalten der Schlagwörter bleibt: ODER, Zähler, Adresse)

## Problem
Filterleiste mit Dropdown, "Weitere Filter", Tag-Leiste, Chips und Formatfeld war gewachsen: gleiche Auswahl an drei Orten, Zähler ohne Bezug zu den anderen Filtern, in der Karte ein eigenes Layout.

## Lösung (Bedienmuster wie Luma, Eventbrite, Meetup, Google Events)
1. **Eine Zeile Suche:** Suchfeld und Filterknopf mit Zahl der gesetzten Filter. Suche findet Umlaute in beiden Schreibweisen, alle Wörter müssen passen.
2. **Schnellauswahl:** Heute, Wochenende, Diese Woche, Dieser Monat, danach die Themen (mehrfach wählbar). Reihenfolge bleibt stabil, Themen ohne Treffer sind gedämpft statt verschwunden.
3. **Ein Filterfenster** (Seitenfenster Desktop, Fenster von unten am Handy, in Liste und Karte dasselbe): Wann, Wo (Format, Stadt), Thema, Quelle, Schlagwörter. Jede Option zeigt, wie viele Events sie unter den übrigen Filtern ergibt. Unten die Trefferzahl als Knopf.
4. **Alles in der Adresse:** `q`, `kat`, `format`, `ort`, `von`, `bis`, `quelle`, `tag`.
5. Events werden einmal geladen und im Browser gefiltert (Treffer und Zähler ohne Wartezeit). Server-API unverändert.
6. Karte und Liquid-Glass-Optik bleiben; Suchleiste in der Karte nutzt dieselbe Komponente.

## Nicht Teil
Standortabfrage, Sortierung, gespeicherte Suchen.
