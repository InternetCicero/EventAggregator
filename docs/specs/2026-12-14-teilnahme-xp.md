# Spec: Zusage, „war dabei“, XP und Statistik (Vision Stufe C)

- **Status:** Approved (Plan vom 2026-12-14), umgesetzt
- **Autor:** Laurenz Polanski (mit Claude)
- **Baut auf:** `docs/vision.md` (Abschnitt 6), `2026-12-08-konten.md`, `2026-12-14-ziele-level.md` (Abschnitt 12)

## 1. Nutzen

Wer zu einem Event geht, soll das festhalten können und dafür einen sichtbaren, ehrlichen Fortschritt bekommen: XP, Level und eine eigene Statistik (Events, Themen). XP gibt es nur mit Konto und nur für Getanes, nicht für Zusagen.

## 2. Regeln

| Aktion | XP |
|---|---|
| „Ich gehe hin“ (Zusage) | 0 |
| „War dabei“, eigene Angabe | 10 |
| mit Textnachweis (z. B. „Zusage per Mail vom 3.12.“) | +5 (zusammen 15) |
| von einem Mitteilnehmer bestätigt (Stufe E) | +10 (zusammen 20, mit Nachweis 25) |

- „War dabei“ nur für freigegebene Events, ab dem Tag des Events und bis 60 Tage danach; höchstens 3 Teilnahmen je Tag (Schutz gegen Massen-Eintragen, nicht gegen ehrliche Nutzer).
- Nachweis: Text bis 120 Zeichen, **kein** Link, keine E-Mail, keine Telefonnummer, kein Upload (Vision Abschnitt 6). Verschlüsselt gespeichert, Kontext je Nutzer und Event.
- Level aus den verdienten XP: Schwellen 0, 25, 75, 150, 250, 400, 600, 900, 1300, 1800, danach alle 600; sinkt nie. Neutral „Level n“.
- XP-Ledger (`xp_ledger`): je (Nutzer, Art, Bezug) einmalig, nur der Server schreibt. Gebuchte XP bleiben beim Entfernen bestehen (je Event einmalig), damit sich XP nicht durch Setzen und Entfernen vervielfachen lassen.
- Optionaler Verweis `eventId` an einem Ziel-Schritt: „war dabei“ hakt ihn im Profil ab, und „Für dich“ gibt Events mit offenem verknüpften Schritt einen Aufschlag.

## 3. Umsetzung

- Schema v11: `attendances`, `xp_ledger` (Fremdschlüssel auf `users`, `ON DELETE CASCADE`).
- Server: `xp/rules.js`, `xp/ledger.js`, `attendance/service.js`, `lib/contactFilter.js`, `routes/me.js` (`/api/me/attendance`, `/api/me/stats`); Export enthält Teilnahmen und XP.
- Client: `lib/attendance.js`, `AttendanceButton`, Seiten `/zusagen` und `/statistik`, `lib/profile/linkedSteps.js`.

## 4. Bedrohungen

| Nr. | Bedrohung | Maßnahme |
|---|---|---|
| C1 | XP erschwindeln durch Mehrfachbuchung | Ledger einmalig je Bezug, Tageslimit, Zeitfenster |
| C2 | XP-Werte vom Client einschleusen | Client sendet nur Status und Nachweistext, XP rechnet der Server |
| C3 | Fremde Daten lesen/ändern (IDOR) | Nutzer-Nr. nur aus der Sitzung, Tests mit zwei Konten |
| C4 | Kontaktdaten/Tracking über den Nachweistext | Filter, 120 Zeichen, verschlüsselt |
| C5 | Event-Nummern raten | nur freigegebene Events, Zahlenformat geprüft, Rate-Limit je Nutzer |

## 5. Akzeptanzkriterien

Alle durch `server/test/attendance.test.js`, `xp-rules.test.js`, `client/test/linked-steps.test.js` und `e2e/tests/teilnahme.spec.js` abgedeckt: Zusage 0 XP; 10/15 XP; keine Doppelbuchung; Regeln (Zukunft, zu alt, nicht freigegeben); Tageslimit; Nachweisfilter; Mandantentrennung; Entfernen und Neueintragen vervielfacht XP nicht; CSRF; Export und vollständige Löschung; ohne Konto keine Anfragen.
