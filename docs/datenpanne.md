# Notfallplan Datenpanne (Art. 33 und 34 DSGVO), Student Hub

Gilt, sobald der Verdacht besteht, dass personenbezogene Daten (E-Mail-Adressen, Konten, Sitzungen, Merklisten) unbefugt gelesen, verändert, kopiert oder vernichtet wurden. Entscheidend ist die **Frist von 72 Stunden** ab Kenntnis für die Meldung an die Aufsichtsbehörde, wenn ein Risiko für die Betroffenen besteht.

## 1. Erkennen (typische Anzeichen)

- Admin zeigt Häufungen bei `login_fail`, `code_fail`, `code_guessing_suspected`, `mail_failed` (Admin, Konten, Hinweise)
- Unbekannte Anmeldungen im Sicherheitsprotokoll, Beschwerden von Mitgliedern über unerwartete Mails oder Zugriffe
- Hinweise von Google Cloud (verdächtige Aktivität), Meldungen von GitHub (Secret Scanning), `journalctl` mit auffälligen Zugriffen
- Verlust oder Diebstahl eines Geräts mit Sicherungskopien, Fund einer Datenbankdatei außerhalb der VM

## 2. Sofortmaßnahmen (in dieser Reihenfolge, Ziel: innerhalb 1 Stunde)

1. **Zeitpunkt der Kenntnis notieren** (die 72 Stunden laufen ab dann).
2. **Zugriff stoppen:** Konten ausschalten (`AUTH_ENABLED=false` in `/opt/eventaggregator/server/.env`, dann `sudo systemctl restart eventaggregator`). Das beendet Anmeldungen und Konten-Routen; bestehende Sitzungen sind damit nicht mehr nutzbar.
3. **Sitzungen entwerten:** bei Verdacht auf gestohlene Sitzungen die Tabelle leeren (nach Sicherung): `sqlite3 /opt/eventaggregator/server/data/events.db "DELETE FROM sessions;"`
4. **Zugangsdaten tauschen:** Admin-Passwort, SMTP-Passwort, `AUTH_PEPPER` (macht alle Einmal-Codes, Zugangscodes und Sitzungen ungültig, die Konten bleiben auffindbar; danach Zugangscodes im Admin neu anlegen), bei Verdacht auf Schlüsselverlust `DATA_KEY` (Achtung: dafür müssen die E-Mail-Adressen mit dem alten Schlüssel entschlüsselt, neu verschlüsselt und der Suchwert neu berechnet werden, vorher Sicherung), SSH-Schlüssel, GitHub-Secrets.
5. **Beweise sichern:** Kopie der Datenbank und der Logs (`journalctl -u eventaggregator`, nginx-Logs) an einen sicheren Ort, nichts überschreiben.
6. **Lücke schließen** (Update, Konfiguration, Abhängigkeit) und erst danach Konten wieder einschalten.

## 3. Bewerten

- Welche Daten sind betroffen (Adressen, Merklisten, Profile)? Wie viele Personen? Seit wann, bis wann?
- War die Adresse verschlüsselt und der Schlüssel (`DATA_KEY`) nicht betroffen? Dann ist das Risiko deutlich geringer; trotzdem dokumentieren.
- Besteht ein Risiko für Rechte und Freiheiten der Betroffenen (Phishing, Belästigung, Identitätsmissbrauch)? Wenn "unwahrscheinlich", ist keine Meldung nötig, die Entscheidung aber schriftlich festhalten.

## 4. Melden (innerhalb von 72 Stunden)

- **Aufsichtsbehörde:** Sächsische Datenschutz- und Transparenzbeauftragte (SDTB), Dresden; Meldeformular nach Art. 33 DSGVO: <https://www.datenschutz.sachsen.de/meldung-eines-datenschutzverstosses.html>. Inhalt: Art der Verletzung, betroffene Kategorien und ungefähre Zahl, Kontakt, wahrscheinliche Folgen, ergriffene und geplante Maßnahmen. Fehlende Angaben dürfen nachgereicht werden.
- **Betroffene (Art. 34), wenn hohes Risiko:** per E-Mail an die betroffenen Mitglieder, in klarer Sprache: was geschah, welche Daten, was wir getan haben, was sie tun sollten (z. B. vorsichtig bei Mails mit "Code", keine Codes weitergeben), Kontakt.
- Mail-Anbieter und Hoster informieren, falls deren Systeme betroffen sein könnten.

## 5. Dokumentieren und lernen

Jede Verletzung (auch nicht gemeldete) in einer Liste festhalten: Datum, Hergang, Daten, Bewertung, Maßnahmen, Entscheidung zur Meldung. Danach Bedrohungsmodell (`docs/specs/2026-12-08-konten.md`, Abschnitt 5) und Tests ergänzen, damit sich das nicht wiederholt.
