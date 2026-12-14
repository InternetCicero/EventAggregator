# Spec: Sichtbarkeit, öffentliches Profil, „Wer ist dabei“ (Vision Stufe E)

- **Status:** Approved (Plan vom 2026-12-14), umgesetzt
- **Autor:** Laurenz Polanski (mit Claude)
- **Baut auf:** `docs/vision.md` (Abschnitt 7), `2026-12-08-konten.md`, `2026-12-14-teilnahme-xp.md`

## 1. Nutzen

Erste Netzwerk-Funktion: Mitglieder können sich zeigen, sehen, wer zu einem Event geht, und die Teilnahme anderer bestätigen. **Privat ist Standard.** Ohne Konto und ohne Freigabe ändert sich nichts.

## 2. Scope

- Tabelle `public_profiles`: eine eigene, schlanke Datenform (Anzeigename, Kurztext ≤160, Arbeitstyp, optional Studienfach, Stadt, bis zu 3 Zielarten). **Nie** wird das verschlüsselte Profil selbst veröffentlicht. Adressierung nur über eine zufällige `public_id` (12 Zeichen), nie über die Nutzer-Nr.
- Tabelle `member_visibility`: drei getrennte Freigaben (Profil, Teilnahmen, Rangliste). Teilnahmen und Rangliste hängen am Profil; wird das Profil zurückgenommen, sind alle drei aus.
- Einmalige Frage nach der Anmeldung („Privat lassen“ merkt nur, dass gefragt wurde).
- „Wer ist dabei“ je Event (`GET /api/me/events/:id/attendees`): nur angemeldet, nur Mitglieder mit Profil- **und** Teilnahme-Freigabe, höchstens 50, Zähler erst ab 3, keine Suche nach Namen.
- Gegenseitige Bestätigung (`POST …/attendees/:publicId/confirm`): nur wer selbst „war dabei“ hat, nicht sich selbst, höchstens 10 je Event; der Bestätigte bekommt die XP-Differenz, der Bestätigende +2 XP (höchstens 10 XP je Woche).
- Melden (Grund aus fester Liste, 10 je Tag) und Blockieren (wirkt in beide Richtungen); Admin-Reiter „Meldungen“ zum Erledigen, Aus- und Einblenden.
- Löschung und Export: alle neuen Tabellen hängen per `ON DELETE CASCADE` am Konto, der Export enthält sie.

## 3. Non-Goals

Nachrichten, Suche nach Mitgliedern, Verzeichnis aller Mitglieder, Profilbilder, freie Links im Profil, automatische Veröffentlichung aus dem Profil.

## 4. Bedrohungen und Gegenmaßnahmen

| Bedrohung | Gegenmaßnahme |
|---|---|
| Scraping einer Mitgliederliste | keine Listen- und Suchroute; „Wer ist dabei“ nur je Event, nur für Angemeldete, höchstens 50, Rate-Limit; `public_id` zufällig und nicht ableitbar |
| Aufzählen von `public_id` | 36^12 Möglichkeiten, einheitliche 404 bei unbekannt, nicht sichtbar, geblockt oder ausgeblendet |
| Belästigung | Blockieren (beidseitig unsichtbar), Melden, Admin-Ausblenden; keine Nachrichtenfunktion; Anzeigename ohne Kontaktdaten |
| Schädliche Inhalte im Profil | feste Zeichenregeln, Kontaktdaten- und Link-Filter, Längenlimits, Ausgabe nur als Text (React-Escaping), Anzeigename-Eindeutigkeit ohne Groß/Klein |
| Re-Identifikation über Teilnahmen | Teilnahmen nur bei eigener Freigabe; Zähler erst ab 3 sichtbaren Mitgliedern; Bestätigung zeigt keine Namen Dritter |
| Bestätigungs-Farming (Ringtausch) | Obergrenzen je Event und Woche, XP für Bestätigende gedeckelt, nur zwischen echten Teilnahmen desselben Events, Rate-Limits |
| IDOR | Nutzer-Nr. nur aus der Sitzung; Zwei-Konten-Tests |
| Meldungs-Missbrauch | feste Gründe, Eindeutigkeit je Melder und Ziel, Tageslimit |
| Zustimmung unklar | Veröffentlichen ist ein eigener Schreibvorgang mit Klick; Rücknahme jederzeit, löscht die öffentliche Form |

## 5. Akzeptanzkriterien

1. Ohne Freigabe ist kein Mitglied für andere sichtbar (Tests `social.test.js`).
2. Ungültige Namen, Kontaktdaten, Arbeitstypen, Zielarten werden mit 400 abgelehnt; Namen sind eindeutig.
3. Bestätigung gibt XP genau einmal je Paar und Event; Obergrenzen greifen.
4. Blockieren, Ausblenden und Rücknahme machen Profil und Teilnahmen unsichtbar.
5. Konto löschen entfernt alles; Export enthält die Daten.
6. Ohne Konto werden keine Anfragen an `/api/me` gestellt; Seiten haben keinen Überlauf bei 375 und 1280 px.
