# Spec: Projekte und Empfehlungen (Vision Stufe G)

- **Status:** Approved (Plan vom 2026-12-14), umgesetzt (Schema v14)
- **Autor:** Laurenz Polanski (mit Claude)
- **Baut auf:** `2026-12-14-sichtbarkeit.md`, `2026-12-14-vernetzen-rangliste.md`

## 1. Nutzen

Mitglieder posten kleine Projekte, andere machen mit, und ein gemeinsamer Abschluss ist ein belastbares Signal (XP, Profil, später Job-Passung). Empfehlungen gibt es nur zwischen Menschen, die wirklich zusammengearbeitet haben.

## 2. Regeln

- **Posten und Mitmachen** nur mit freigegebenem öffentlichem Profil. Projekte erscheinen sofort (Auto-Veröffentlichung), mit Obergrenzen: 3 neue je Tag, 3 offene gleichzeitig, höchstens 10 Bewerbungen je Tag und 5 offene Bewerbungen. Titel 4–80, Beschreibung 20–800 Zeichen, Kategorie und Format aus fester Liste, Stadt, bis zu 5 Fähigkeiten, Gruppengröße 2–8. Keine Links, E-Mail-Adressen oder Telefonnummern.
- **Stati:** `open` → `running` (Start, keine neuen Bewerbungen) → `done`; `closed` ohne Abschluss. Jede andere Folge wird mit 409 abgelehnt. Der Inhaber nimmt Bewerbungen an oder lehnt ab (Annahme: +5 XP, höchstens 15 je Woche).
- **Abschluss:** Der Inhaber markiert „abgeschlossen“ (frühestens 24 Stunden nach dem Anlegen, mindestens eine weitere angenommene Person). Jedes angenommene Mitglied bestätigt einzeln, innerhalb von 30 Tagen. **XP erst, wenn mindestens zwei Beteiligte bestätigt haben**: +30 je Bestätigtem (höchstens 3 Projekte je Woche), Inhaber zusätzlich +5 je bestätigtem Mitglied (höchstens 4).
- **Empfehlungen:** nur zwischen Beteiligten eines abgeschlossenen Projekts, die beide bestätigt haben; Text 20–600 Zeichen, verschlüsselt gespeichert; höchstens 5 je Autor und Projekt. **Sichtbar erst nach Freigabe** durch die empfohlene Person (+10 XP für sie, +2 für den Autor, höchstens 10 je Woche). Jederzeit verbergen (Empfänger) oder zurückziehen (Autor); die XP bleiben (einmalig je Empfehlung), damit Zurückziehen und Neuschreiben keine XP erzeugt. Keine Sterne.
- Abgeschlossene Projekte und freigegebene Empfehlungen erscheinen auf dem öffentlichen Profil.
- Melden (`kind: project`), Blockieren und Admin-Ausblenden (`POST /api/admin/projects/:id/hide|unhide`) wirken wie bei Profilen.

## 3. Non-Goals

Chat, Dateien, Aufgabenverwaltung, Bezahlung, Sterne-Bewertungen.

## 4. Bedrohungen

| Bedrohung | Gegenmaßnahme |
|---|---|
| Projekt-Spam | Tages- und Offen-Limits, Melden, Admin-Ausblenden, Auto-Veröffentlichung nur für Sichtbare |
| XP-Farming mit Scheinkonten | Abschluss nur zu zweit bestätigt, Mindestlaufzeit 24 Stunden, Wochen-Deckel, Zusage-Deckel, Konten nur per Zugangscode |
| Gefälschte Empfehlungen | nur zwischen bestätigten Beteiligten, Freigabe durch Empfänger, Rücknahme jederzeit |
| Kontaktdaten und Links in Freitext | gemeinsamer Filter, Ausgabe nur als Text |
| Belästigung über Bewerbungen | Blockieren macht Projekte und Bewerbungen unsichtbar; Ablehnen ohne Begründungstext |
| IDOR | Nutzer-Nr. nur aus der Sitzung, Inhaber-Aktionen prüfen Besitz (404 bei Fremden), Bewerberliste nur für den Inhaber |
| Sichtbarkeit geschlossener Projekte | nur Beteiligte; ausgeblendete nirgends |

## 5. Akzeptanz

`server/test/projects.test.js` (8 Tests) und `e2e/tests/projekte.spec.js`: Validierung, Limits, Ablauf mit XP-Bilanz, Empfehlungs-Sichtbarkeit, Frist, Platzgrenze, Blockieren, Melden, Löschung, Export.
