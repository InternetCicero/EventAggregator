require('dotenv').config({ quiet: true });
const cron = require('node-cron');

const app = require('./app');
const { runAllActiveSources } = require('./scraper/runSource');
const jobsRepo = require('./db/jobsRepo');
const statsRepo = require('./db/statsRepo');

const { assertAdminConfig } = require('./config/assertAdminConfig');
const { assertAuthConfig, authEnabled } = require('./config/assertAuthConfig');

// Ohne starke Admin-Zugangsdaten gar nicht erst starten (Spec 2026-12-07-security-haertung, F4)
try {
  for (const w of assertAdminConfig()) console.warn(`[sicherheit] ${w}`);
} catch (err) {
  console.error(`[sicherheit] ${err.message}`);
  process.exit(1);
}

// Konten brauchen vollständige Konfiguration (Spec 2026-12-08-konten, AC-10); ohne AUTH_ENABLED=true gibt es sie nicht
try {
  for (const w of assertAuthConfig()) console.warn(`[sicherheit] ${w}`);
} catch (err) {
  console.error(`[sicherheit] ${err.message}`);
  process.exit(1);
}

const PORT = process.env.PORT || 4000;
const JOB_MAX_AGE_DAYS = Number(process.env.JOB_MAX_AGE_DAYS) || 90;

// Sicherheitsnetz: ein einzelner fehlerhafter Hintergrund-Task (z. B. OCR-Worker)
// soll den ganzen Server nicht abschießen.
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
});
process.on('unhandledRejection', (err) => {
  console.error('[unhandledRejection]', err);
});

// Automatisches Scraping alle 6 Stunden, kein API-Key/KI beteiligt
cron.schedule('0 */6 * * *', async () => {
  console.log('[cron] Starte automatischen Scrape-Lauf...');
  const results = await runAllActiveSources();
  console.log('[cron] Fertig:', results);
});

// Stellen mit abgelaufener Frist oder ohne Aktualisierung seit
// JOB_MAX_AGE_DAYS Tagen täglich ausblenden (Spec AC-18/AC-19)
function expireJobs() {
  const expired = jobsRepo.expireJobs({ maxAgeDays: JOB_MAX_AGE_DAYS });
  if (expired) console.log(`[cron] ${expired} Stelle(n) abgelaufen`);
}
cron.schedule('15 3 * * *', expireJobs);
expireJobs();

// Einzelaufrufe der Besucherstatistik zu Tageswerten verdichten (Spec AC-11)
function compactStats() {
  const removed = statsRepo.compactOldViews();
  if (removed) console.log(`[cron] ${removed} Statistik-Aufruf(e) verdichtet`);
}
cron.schedule('30 3 * * *', compactStats);
compactStats();

// Bereinigung der Konten-Daten (abgelaufene Codes und Sitzungen, unbestätigte Registrierungen, Protokoll, inaktive Konten)
if (authEnabled()) {
  // Alte Klartext-Kontodaten einmalig verschlüsseln, bevor der Server Anfragen annimmt
  const migrated = require('./auth/userData').encryptLegacyRows();
  if (migrated) console.log(`[sicherheit] ${migrated} Kontodaten-Zeilen verschlüsselt`);
  const { runCleanup } = require('./auth/cleanup');
  const cleanup = () => {
    const r = runCleanup();
    console.log(`[cron] Konten-Bereinigung: ${JSON.stringify(r)}`);
  };
  cron.schedule('45 3 * * *', cleanup);
  cleanup();
}

const listenArgs = process.env.BIND_HOST ? [PORT, process.env.BIND_HOST] : [PORT];
app.listen(...listenArgs, () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
});
