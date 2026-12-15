# Spec: Jobs und Praktika nur mit Konto

- **Status:** umgesetzt
- **Baut auf:** `2026-10-04-jobs-praktika.md`, `2026-12-08-konten.md`

## Regeln

- Ist der Konten-Betrieb an (`AUTH_ENABLED`), liefern `GET /api/jobs` und `GET /api/jobs/:id` ohne Sitzung 401. Ist er aus, bleibt alles offen (es gibt dann keine Anmeldung).
- `GET /api/jobs/teaser` ist öffentlich: Gesamtzahl und bis zu 12 Karten mit nur Art, Abschluss, Arbeitsmodus und Ort. Nie Titel, Firma, Links, Kontakt oder Nummer.
- `GET /api/jobs/meta` und das Einreichen (`POST /api/jobs`) bleiben offen, damit das Formular wie bisher geht.
- Oberfläche ohne Konto: `/jobs` und „Für dich“ zeigen gesperrte Karten mit „Anmelden, um freizuschalten“, `/jobs/:id` verweist auf die Anmeldung.

## Akzeptanz

`server/test/jobs-members-only.test.js`, `e2e/tests/jobs-sperre.spec.js`.
