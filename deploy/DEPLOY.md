# Deployment auf Google Cloud Free Tier (Always Free)

Ziel: eine dauerhaft kostenlose `e2-micro`-VM, auf der Backend (Node/Express +
SQLite + Playwright) und das gebaute React-Frontend zusammen über nginx laufen.

## Voraussetzungen

- Google-Konto + [Google Cloud Console](https://console.cloud.google.com/) (Kreditkarte bei Anmeldung nötig, wird im Always-Free-Rahmen nicht belastet)
- Always-Free `e2-micro` gibt es nur in diesen Regionen: `us-west1`, `us-central1`, `us-east1`

## 1. VM erstellen

In der Cloud Console → **Compute Engine → VM-Instanzen → Instanz erstellen**:

- **Region/Zone**: `us-central1` (oder `us-west1` / `us-east1`)
- **Maschinentyp**: `e2-micro` (im Always-Free-Kontingent)
- **Boot-Laufwerk**: Debian 12, Standardpersistenzspeicher **max. 30GB** (Always-Free-Limit)
- **Firewall**: Häkchen bei **"HTTP-Traffic zulassen"** und **"HTTPS-Traffic zulassen"** setzen
- Erstellen klicken

> Falls "Es ist keine Kapazität verfügbar" erscheint: andere der drei Regionen probieren.

## 2. Per SSH verbinden

In der VM-Liste bei der neuen Instanz auf **SSH** klicken (öffnet ein Browser-Terminal, kein extra Tool nötig).

## 3. Setup-Skript ausführen

```bash
curl -fsSL https://raw.githubusercontent.com/InternetCicero/EventAggregator/main/deploy/setup-vm.sh | sudo bash
```

Das Skript installiert Node.js, nginx, Chromium (für Playwright), richtet eine
2GB-Swap-Datei ein (wichtig bei nur 1GB RAM), klont das Repo nach
`/opt/eventaggregator`, baut das Frontend und startet Backend + nginx.

Dauer: ca. 5–10 Minuten.

## 4. Nacharbeiten

**Admin-Passwort ändern** (Pflicht — sonst läuft die App mit `admin`/`changeme` im Netz):
```bash
sudo nano /opt/eventaggregator/server/.env
sudo systemctl restart eventaggregator
```

**Domain/IP in nginx eintragen** (externe IP steht in der VM-Übersicht der Cloud Console):
```bash
sudo nano /etc/nginx/sites-available/eventaggregator
# server_name DEINE-DOMAIN-ODER-IP;  ->  server_name 34.12.34.56;  (oder deine Domain)
sudo nginx -t && sudo systemctl reload nginx
```

Danach ist die Seite unter `http://<externe-IP>` erreichbar.

## 5. HTTPS (optional, nur mit eigener Domain)

Eine externe IP allein reicht für TLS nicht — du brauchst einen DNS-A-Record,
der auf die IP zeigt. Dann:

```bash
sudo certbot --nginx -d deine-domain.de
```

certbot richtet automatisch HTTPS + Redirect ein und erneuert das Zertifikat
selbstständig.

## 6. Später aktualisieren

Wenn im Repo etwas Neues gepusht wurde:

```bash
sudo bash /opt/eventaggregator/deploy/update.sh
```

## 7. Tägliches Backup einrichten

Auf der VM (einmalig, nach dem ersten Setup):

```bash
sudo -u eventaggregator git -C /opt/eventaggregator pull
```

```bash
sudo bash /opt/eventaggregator/deploy/install-backup.sh
```

Das installiert `sqlite3`, legt einen Cron-Job an (täglich 03:30 Uhr) und macht direkt einen Testlauf.
Die letzten 14 Sicherungen liegen komprimiert in `/var/backups/eventaggregator/`.

Eine Sicherung auf den eigenen Mac holen (auf dem Mac ausführen):

```bash
gcloud compute scp "event-aggregator:/var/backups/eventaggregator/*.gz" ~/Downloads/ --zone=us-central1-a --project=n8n-kalender-498513
```

Wiederherstellen (auf der VM, `DATEI` durch den Dateinamen ersetzen):

```bash
sudo systemctl stop eventaggregator && sudo gunzip -c /var/backups/eventaggregator/DATEI.db.gz > /tmp/restore.db && sudo cp /tmp/restore.db /opt/eventaggregator/server/data/events.db && sudo chown eventaggregator:eventaggregator /opt/eventaggregator/server/data/events.db && sudo rm -f /opt/eventaggregator/server/data/events.db-wal /opt/eventaggregator/server/data/events.db-shm && sudo systemctl start eventaggregator
```

> Die Backups liegen auf derselben VM. Fällt die VM komplett aus, sind sie mit weg —
> ziehen Sie deshalb gelegentlich eine Kopie auf den eigenen Rechner (Befehl oben).

## 8. Automatisches Deployment per GitHub Actions

Bei jedem Push auf `main` prüft GitHub, ob das Frontend baut, verbindet sich dann per SSH mit der VM
und führt `deploy/update.sh` aus (`git pull`, Abhängigkeiten, Build, Neustart, Health-Check).
Der Workflow liegt in `.github/workflows/deploy.yml`, ein manueller Start ist unter *Actions → Deploy → Run workflow* möglich.

**Einmalige Einrichtung:**

1. Auf dem Mac ein eigenes Schlüsselpaar nur für das Deployment erzeugen (ohne Passphrase, `Enter` drücken):

```bash
ssh-keygen -t ed25519 -f ~/.ssh/eventaggregator_deploy -C "github-actions-deploy"
```

2. Den **öffentlichen** Schlüssel anzeigen und kopieren:

```bash
cat ~/.ssh/eventaggregator_deploy.pub
```

3. Auf der VM (Browser-SSH) an die erlaubten Schlüssel des Benutzers anhängen (`SCHLUESSEL` durch die kopierte Zeile ersetzen, in einfachen Anführungszeichen lassen):

```bash
echo 'SCHLUESSEL' >> ~/.ssh/authorized_keys
```

4. Im GitHub-Repo unter *Settings → Secrets and variables → Actions → New repository secret* drei Secrets anlegen:

| Name | Wert |
|---|---|
| `VM_HOST` | externe IP der VM (oder `student.laurenz-polanski.de`) |
| `VM_USER` | der Benutzername auf der VM (der Teil vor `@` im SSH-Prompt, z. B. `laurip`) |
| `VM_SSH_KEY` | Inhalt der **privaten** Datei: `cat ~/.ssh/eventaggregator_deploy` (komplett inkl. `BEGIN`/`END`-Zeilen) |

Der private Schlüssel gehört nur in das GitHub-Secret, niemals ins Repo. Der Benutzer braucht `sudo`-Rechte ohne Passwort; das ist auf Google-Cloud-VMs für den SSH-Benutzer Standard.

## 9. Sicherheits-Header und Begrenzungen von nginx übernehmen

Die Seite selbst (HTML) liefert nginx aus, deshalb gehören einige Sicherheits-Header (HSTS, `frame-ancestors`, `nosniff`) und die Begrenzung der API-Aufrufe in die nginx-Konfiguration auf der VM. Das passiert **nicht automatisch** beim Deploy. Die fertigen Zeilen stehen in `deploy/nginx.conf`.
Die Content-Security-Policy gilt zusätzlich schon über das Meta-Tag in der Seite und wirkt ohne diesen Schritt.

1. Die aktuelle Konfiguration sichern und ansehen (certbot hat sie um den HTTPS-Teil ergänzt):

```bash
sudo cp /etc/nginx/sites-available/eventaggregator /etc/nginx/sites-available/eventaggregator.bak
```

2. In `/etc/nginx/sites-available/eventaggregator` aus `deploy/nginx.conf` übernehmen:
   - die Zeile `limit_req_zone …` ganz oben, **außerhalb** von `server { }`
   - im `server`-Block mit `listen 443` die `add_header`-Zeilen und `client_max_body_size 6m;`
   - im Block `location /api/` die zwei Zeilen `limit_req …` und `limit_req_status 429;`

3. Prüfen und neu laden (bei einem Fehler in der Prüfung nichts neu laden, sondern die Sicherung zurückkopieren):

```bash
sudo nginx -t
```

```bash
sudo systemctl reload nginx
```

4. Kontrolle von außen:

```bash
curl -sI https://student.laurenz-polanski.de/ | grep -iE "strict-transport|content-security|x-content-type|referrer-policy"
```

**Zugangsdaten des Admin:** Der Server startet nicht mehr ohne `ADMIN_USER` und `ADMIN_PASSWORD` in `/opt/eventaggregator/server/.env` (und nicht mit `changeme`). Vor dem Deploy prüfen, ohne das Passwort anzuzeigen:

```bash
sudo grep -cE '^(ADMIN_USER|ADMIN_PASSWORD)=.+' /opt/eventaggregator/server/.env
```

Die Ausgabe muss `2` sein. Ein Passwort ab 12 Zeichen wird empfohlen (kürzere starten mit einer Warnung im Log).

## 10. Konten einschalten (Spec 2026-12-08-konten)

Konten sind standardmäßig **aus** (`AUTH_ENABLED=false`). Der Server startet mit eingeschalteten Konten nur, wenn alles unten Genannte gesetzt ist. Reihenfolge: erst vorbereiten, dann deployen, dann einschalten.

**1. Schlüssel erzeugen** (auf der VM; die Ausgaben nirgends veröffentlichen):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Das ist `AUTH_PEPPER`. Für `DATA_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

`DATA_KEY` zusätzlich **offline sichern** (z. B. im Passwortmanager). Ohne ihn sind die gespeicherten E-Mail-Adressen nicht mehr lesbar, auch nicht aus Sicherungen.

**2. In `/opt/eventaggregator/server/.env` eintragen** (Rechte `600`, Besitzer der Dienst-Benutzer; `setup-vm.sh` setzt das bei Neuanlage, bei bestehenden Installationen einmal selbst):

```bash
sudo chmod 600 /opt/eventaggregator/server/.env
```

Werte (alle Pflicht bei eingeschalteten Konten, `PUBLIC_ORIGIN` nur mit `https://`): `AUTH_PEPPER`, `DATA_KEY`, `SMTP_HOST`, `SMTP_PORT` (465 oder 587, **nicht 25**, das sperrt Google Cloud), `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` (z. B. `Student Hub <noreply@laurenz-polanski.de>`), `PUBLIC_ORIGIN=https://student.laurenz-polanski.de`. `AUTH_ENABLED` bleibt zunächst `false`.

**Mail bei manitu:** `SMTP_HOST=mail.manitu.de`, `SMTP_PORT=465`, `SMTP_USER` und `MAIL_FROM` mit derselben Adresse (eigenes Postfach `noreply@laurenz-polanski.de`, nicht das Consulting-Postfach). manitu erlaubt etwa 100 Mails pro Stunde, der Server begrenzt sich auf 90. Postfach anlegen: mein.manitu.de, Webhosting-Pakete, konfigurieren, E-Mail-Adressen, Typ "Postfach". Den AV-Vertrag schließen Sie ebenfalls im Kunden-Menü (kostenlos, online), speichern Sie ihn als PDF mit Datum.

**3. Absender absichern (DNS beim Domain-Anbieter):** SPF-Eintrag (TXT) für den Absender, DKIM-Schlüssel des Mail-Anbieters (TXT/CNAME laut dessen Anleitung) und DMARC (TXT `_dmarc`, zunächst `v=DMARC1; p=quarantine; rua=mailto:consulting@laurenz-polanski.de`, später `p=reject`). Ohne diese Einträge landen Anmelde-Mails im Spam oder lassen sich fälschen. Test: Mail an eine eigene Adresse schicken und in "Original anzeigen" SPF, DKIM, DMARC auf PASS prüfen.

**4. Nginx:** `deploy/nginx.conf` enthält die zusätzliche Zone `auth` (1 Anfrage pro Sekunde, Burst 5) für `/api/auth/`. Wie in Abschnitt 9: `limit_req_zone`-Zeile oben einfügen und den Block `location /api/auth/ { … }` vor `location /api/` setzen, dann `sudo nginx -t` und `sudo systemctl reload nginx`.

**5. Sicherung der Datenbank:** Das aktualisierte `backup.sh` legt Sicherungen nur für root lesbar ab. Nach dem Update einmal `sudo bash /opt/eventaggregator/deploy/install-backup.sh` ausführen. Kopien auf dem eigenen Rechner nur auf verschlüsseltem Laufwerk aufbewahren und nach 14 Tagen löschen.

**6. Pflichtpunkte zur VM (vor dem Einschalten prüfen, Spec Abschnitt 5, B18):**

- SSH nur mit Schlüssel: `sudo grep -E '^(PasswordAuthentication|PermitRootLogin)' /etc/ssh/sshd_config` muss `PasswordAuthentication no` und `PermitRootLogin no` (oder `prohibit-password`) zeigen.
- Automatische Sicherheitsupdates: `systemctl is-enabled unattended-upgrades` (falls nicht vorhanden: `sudo apt install unattended-upgrades`).
- Firewall: In der Google-Cloud-Konsole unter "VPC-Netzwerk, Firewall" dürfen nur 22 (besser auf die eigene IP begrenzt), 80 und 443 offen sein.
- Der Node-Port 4000 ist von außen nicht erreichbar (nur über nginx): `curl -sI --max-time 5 http://<externe-IP>:4000/api/health` muss scheitern; zusätzlich `BIND_HOST=127.0.0.1` in der `.env` setzen.
- Datenbankdatei nur für den Dienstbenutzer lesbar: `stat -c '%a %U' /opt/eventaggregator/server/data/events.db` zeigt `600`.
- Dienst läuft nicht als root: `ps -o user= -C node`.
- `.env` hat Rechte 600: `stat -c '%a' /opt/eventaggregator/server/.env`.

**7. Rechtliches vor dem Einschalten:** `docs/verarbeitungsverzeichnis.md` ausfüllen, Auftragsverarbeitungsverträge mit dem Mail-Anbieter und Google Cloud ablegen, Datenschutzerklärung und Nutzungsregeln prüfen lassen (kommen mit der Oberfläche), `docs/datenpanne.md` lesen und die Behörde eintragen.

**8. Einschalten:** `AUTH_ENABLED=true` setzen, `sudo systemctl restart eventaggregator`, im Log `journalctl -u eventaggregator -n 20` auf Fehler prüfen (bei unvollständiger Konfiguration beendet sich der Server und nennt den Grund). Zum Ausschalten `AUTH_ENABLED=false` und Neustart.

**Datenbank vor dem Update sichern** (die Migration legt nur neue Tabellen an und kopiert die Datei zusätzlich selbst nach `events.db.vor-v9.bak`):

```bash
sudo bash /opt/eventaggregator/deploy/backup.sh
```

## 11. IPv6 und DNS für student.laurenz-polanski.de

**Warum:** Bei manitu gilt für alle Subdomains ein Platzhalter `*.laurenz-polanski.de` (A und AAAA), der auf das Webhosting der Hauptseite zeigt. `student` hat einen eigenen A-Eintrag auf die VM, aber keinen eigenen AAAA-Eintrag. Geräte mit IPv6 landen deshalb beim manitu-Server: dort erscheint die Hauptseite mit der Warnung „Nicht sicher", weil das Zertifikat nicht zu `student.` passt. Die VM braucht darum eine eigene IPv6-Adresse, auf die ein AAAA-Eintrag für `student` zeigt.

**Stand 2026-12-17: Variante B ist umgesetzt.** Ein eigener AAAA-Eintrag von manitu (Ziel `2a00:1828:3000::1:35c0:2`) war wieder aufgetaucht, deshalb zeigte das Handy die Warnung „Diese Verbindung ist nicht privat". Subnetz `default` (us-central1) und VM `event-aggregator` laufen jetzt auf Dual-Stack, die VM hat die IPv6 `2600:1900:4000:ca25::`, die Firewall-Regel `allow-http-https-ipv6` (tcp 80/443, `::/0`) besteht, nginx hört auf `[::]:443`, und der AAAA-Eintrag `student` bei manitu zeigt auf diese Adresse. Die Variante A unten bleibt als Rückfall-Lösung stehen.

**Variante A, ohne Änderung in der Cloud (früher gewählt, jetzt nicht mehr aktiv):** Nur bei manitu die IPv6-Antwort für `student` entfernen, sodass nur noch IPv4 (die VM) übrig bleibt.

1. Im manitu-DNS der Domain die Einträge ansehen. Gibt es einen eigenen **AAAA**-Eintrag für `student`, löschen.
2. Gibt es keinen, kommt die Antwort vom Platzhalter-AAAA `*` (Ziel `2a00:1828:3000::1:35c0:2`). Diesen AAAA-Eintrag `*` löschen. Die Hauptseite behält ihren eigenen AAAA-Eintrag für `laurenz-polanski.de`. Andere Subdomains, die nur über den Platzhalter liefen, haben danach kein IPv6 mehr und laufen nur noch über IPv4, das ist unkritisch. Die A-Einträge bleiben unverändert.
3. Kontrolle mit dem DoH-Befehl unten: die AAAA-Antwort für `student` muss leer sein. Wegen der TTL von 24 Stunden kann es bis zu einen Tag dauern, bis alle Geräte den neuen Stand haben.

**Variante B, mit IPv6 auf der VM (umgesetzt):**

**Reihenfolge für Variante B (zuerst die VM, dann DNS, sonst läuft IPv6 ins Leere):**

1. **Subnetz auf Dual-Stack stellen** (Cloud Console: VPC-Netzwerk, Subnetz der Region `us-central1`, Bearbeiten, IP-Stack-Typ „IPv4 und IPv6", IPv6-Zugriffstyp „Extern"). Zeigt die Console das für das Standardnetz nicht an, das Netzwerk zuerst auf den Modus „benutzerdefiniert" umstellen (verlustfrei). Als Befehl, mit dem Namen des Subnetzes aus der Konsole:

```bash
gcloud compute networks subnets update SUBNETZ --region=us-central1 --stack-type=IPV4_IPV6 --ipv6-access-type=EXTERNAL --project=n8n-kalender-498513
```

2. **Die VM auf Dual-Stack stellen** (VM stoppen ist nicht nötig, die Netzwerkschnittstelle wird geändert):

```bash
gcloud compute instances network-interfaces update event-aggregator --network-interface=nic0 --stack-type=IPV4_IPV6 --zone=us-central1-a --project=n8n-kalender-498513
```

3. **Die IPv6-Adresse ablesen** (Feld `ipv6AccessConfigs[0].externalIpv6`):

```bash
gcloud compute instances describe event-aggregator --zone=us-central1-a --project=n8n-kalender-498513 --format="value(networkInterfaces[0].ipv6AccessConfigs[0].externalIpv6)"
```

4. **Firewall für IPv6 öffnen.** Die Regeln „HTTP/HTTPS zulassen" gelten nur für IPv4. Eigene Regeln anlegen (Netzwerk anpassen, falls nicht `default`):

```bash
gcloud compute firewall-rules create allow-http-https-ipv6 --network=default --direction=INGRESS --action=ALLOW --rules=tcp:80,tcp:443 --source-ranges=::/0 --project=n8n-kalender-498513
```

5. **nginx hört auf IPv6.** In `/etc/nginx/sites-available/eventaggregator` muss im HTTPS-Block neben `listen 443 ssl;` auch `listen [::]:443 ssl;` stehen (certbot trägt es meist ein, sonst ergänzen). Dann:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

6. **Von der VM aus prüfen**, dass IPv6 antwortet (`ADRESSE` durch die IPv6 aus Schritt 3 ersetzen):

```bash
curl -6 -sI --resolve student.laurenz-polanski.de:443:[ADRESSE] https://student.laurenz-polanski.de/ | head -3
```

7. **Erst jetzt DNS bei manitu:** Für `student` einen eigenen **AAAA**-Eintrag mit der IPv6 aus Schritt 3 anlegen. Der A-Eintrag auf `35.208.233.8` bleibt. Die TTL beträgt 24 Stunden, bis alle Geräte den neuen Stand haben, kann es einen Tag dauern. Ohne den eigenen AAAA-Eintrag gewinnt weiter der Platzhalter.

**Kontrolle** (zeigt die Einträge, die öffentliche Resolver sehen; bei Variante A darf keine Adresse zurückkommen, bei Variante B muss die IPv6 der VM kommen):

```bash
curl -s -H 'accept: application/dns-json' 'https://cloudflare-dns.com/dns-query?name=student.laurenz-polanski.de&type=AAAA'
```

Bei Variante B muss die Antwort die IPv6 der VM zeigen, nicht `2a00:1828:3000::1:35c0:2` (manitu). Dann im Browser `https://student.laurenz-polanski.de` öffnen: Schloss-Symbol, Student Hub.

**Bei Problemen:** Als Notlösung den Platzhalter-AAAA `*` bei manitu löschen, falls der Anbieter das erlaubt. Dann haben aber auch andere Subdomains keinen IPv6-Eintrag mehr. Und: `ping6`/IPv6 von der VM nach außen funktioniert nur, wenn das Subnetz „Extern" ist.

## 12. Chat-Zugriff auf die Admin-Daten (MCP, nur lesend)

Der kleine Server in `mcp/` lässt dich im Chat fragen: „Wie viele Besucher diese Woche?", „Welche Events warten auf Freigabe?", „Gibt es offene Meldungen oder Warnungen?". Er läuft **lokal auf deinem Computer** (stdio), ruft ausschließlich `GET /api/admin/*` auf und kann nichts ändern. Auf dem Server ist nichts Neues nötig.

1. Einmalig: `cd mcp && npm ci`
2. In Claude Desktop unter Einstellungen → Entwickler → Konfiguration bearbeiten eintragen (Pfad anpassen):

```json
{
  "mcpServers": {
    "student-hub": {
      "command": "node",
      "args": ["/PFAD/zu/EventAggregator/mcp/src/index.js"],
      "env": {
        "STUDENT_HUB_URL": "https://student.laurenz-polanski.de",
        "ADMIN_USER": "…",
        "ADMIN_PASSWORD": "…"
      }
    }
  }
}
```

Mit Claude Code: `claude mcp add student-hub --env STUDENT_HUB_URL=https://student.laurenz-polanski.de --env ADMIN_USER=… --env ADMIN_PASSWORD=… -- node /PFAD/zu/EventAggregator/mcp/src/index.js`

Werkzeuge: `status`, `statistik`, `events`, `jobs`, `quellen`, `zugangscodes`, `konten`, `meldungen`, `ressourcen`, `sicherheitslog`, `warnungen`. Die Konto-Werkzeuge antworten nur, wenn `AUTH_ENABLED=true` ist.

Sicherheit: Die Zugangsdaten stehen nur in der Konfiguration auf deinem Computer, nie im Repository. Der Client verlangt https (außer localhost), sendet nur GET, erlaubt nur Pfade unter `/api/admin` und gibt keine Zugangsdaten in Fehlermeldungen aus. Konten erscheinen maskiert, Zugangscodes nie im Klartext, Profile und CV-Inhalte gar nicht. Schreibaktionen (freigeben, ausblenden) gibt es bewusst noch nicht; sie kämen später mit eigenem Zugang und Rückfrage je Aktion.

## Bekannte Grenzen dieser Konfiguration

- **1GB RAM**: Chromium (Playwright) läuft, aber nicht mehrere Scrape-Läufe
  gleichzeitig — der Scraper arbeitet Quellen ohnehin sequentiell ab, das
  passt. Bei `MemoryMax=700M` im systemd-Service wird der Prozess neu
  gestartet, falls doch mal etwas ausufert (Absturzschutz statt System-OOM).
- **SQLite-Datei liegt auf der VM-Festplatte**: kein separates Backup
  automatisch eingerichtet. Empfehlung: gelegentlich
  `/opt/eventaggregator/server/data/events.db` sichern (z. B. `scp` auf den
  eigenen Rechner oder ein Cron-Job, der die Datei in einen Cloud-Storage-Bucket kopiert).
- **Kein automatisches OS-Update**: gelegentlich `sudo apt update && sudo apt upgrade` ausführen.
