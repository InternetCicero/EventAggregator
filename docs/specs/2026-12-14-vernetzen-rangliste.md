# Spec: Vernetzen und Rangliste (Vision Stufe F)

- **Status:** Approved (Plan vom 2026-12-14), umgesetzt
- **Autor:** Laurenz Polanski (mit Claude)
- **Baut auf:** `2026-12-14-sichtbarkeit.md`, `2026-12-14-teilnahme-xp.md`

## 1. Nutzen

Mitglieder mit freigegebenem Profil können sich gegenseitig vernetzen (beide müssen zustimmen) und in einer freiwilligen Rangliste vergleichen. Neuer Hauptbereich „Netzwerk“, nur mit Konto sichtbar.

## 2. Regeln

- Anfrage nur an **sichtbare** Profile (freigegeben, nicht ausgeblendet, nicht blockiert), adressiert über `public_id`. Höchstens 10 Anfragen je 24 Stunden, höchstens 100 offene.
- Bestätigung durch die Gegenseite: **+5 XP für beide**, je Paar einmalig (Ledger-Bezug `a:b`). Höchstens 25 Verbindungs-XP je Woche und Person. Trennen löscht die Verbindung, die XP bleiben (erneutes Vernetzen bringt nichts).
- Fragen sich beide gleichzeitig an, gilt die zweite Anfrage als Bestätigung.
- Ablehnen: die anfragende Seite sieht weiter „Anfrage gesendet“ und kann nicht erneut anfragen (kein Signal der Ablehnung, kein Nachbohren).
- Zurückziehen und Trennen jederzeit. Keine E-Mail-Benachrichtigung, Anfragen erscheinen nur unter „Netzwerk → Kontakte“.
- Rangliste `GET /api/me/leaderboard?scope=alle|gruppe&period=woche|gesamt`: nur Mitglieder mit Profil- **und** Ranglisten-Freigabe, Top 50 mit Rang, Name, Level, XP; „Gruppe“ = gleiche Herkunft (Zugangscode). Wochenwertung = letzte 7 Tage. Den eigenen Rang liefert der Server nur der eigenen Person und nur mit eigener Freigabe. Blockierte sehen einander nicht.

## 3. Bedrohungen

| Bedrohung | Gegenmaßnahme |
|---|---|
| Anfrage-Spam, Belästigung | Tages- und Offen-Limit, Blockieren löscht die Sichtbarkeit in beide Richtungen, Ablehnung unsichtbar |
| XP-Farming über Scheinkonten | XP erst nach Bestätigung, Wochen-Deckel, je Paar einmalig, Konten nur per Zugangscode, Rangliste nur freiwillig |
| Auflisten aller Mitglieder | Rangliste nur mit Freigabe, höchstens 50; keine Suche; Anfragen nur über zufällige `public_id` |
| Zustand verrät Privates | Gegenüber erscheint in der Liste nur, solange es sichtbar ist; einheitliche 404 |
| IDOR | Nutzer-Nr. nur aus der Sitzung; Zwei-Konten-Tests (`server/test/connections.test.js`) |

## 4. Akzeptanzkriterien

Tests decken ab: Anfrage/Bestätigung/XP einmalig, Gegenanfrage, Ablehnung, Blockieren, unsichtbare Ziele, Tageslimit, Rangliste (Freigabe, Gruppe, Woche, Ausblenden, kein fremder Rang), Löschung und Export; e2e prüft Navigation nur mit Konto, Annehmen, Rangliste, Überlauf bei 375 und 1280 px (Schema v13).
