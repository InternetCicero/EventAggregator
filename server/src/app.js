// Express-App ohne listen() und ohne Cron, damit Tests sie auf einem
// zufälligen Port starten können. Gestartet wird sie in index.js.
const express = require('express');
const cors = require('cors');
const securityHeaders = require('./middleware/securityHeaders');
const { createLimiter } = require('./middleware/rateLimit');

require('./db/index'); // ensure schema is created

const eventsRouter = require('./routes/events');
const { router: jobsRouter } = require('./routes/jobs');
const adminRouter = require('./routes/admin');
const statsRouter = require('./routes/stats');
const { authEnabled } = require('./config/assertAuthConfig');

const app = express();

// Hinter nginx (127.0.0.1) kommt die echte Client-IP aus X-Forwarded-For; sie wird nur
// kurz für die Tageskennung der Statistik gebraucht und nie gespeichert.
app.set('trust proxy', 'loopback');

// Die Seite spricht die API über denselben Ursprung an (nginx bzw. Vite-Proxy): CORS nur auf ausdrücklichen Wunsch
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
if (corsOrigins.length) app.use(cors({ origin: corsOrigins }));

app.use(securityHeaders);
app.use('/api', createLimiter({ windowMs: 60_000, max: 300 })); // Auffangnetz für alles
// Die Merkliste im Konto darf größer sein und hat deshalb einen eigenen Parser (routes/userData.js)
const jsonParser = express.json({ limit: '100kb' });
// Der Abgleich einer Kontaktliste schickt bis zu 2000 Hashes (je ca. 80 Byte) und bekommt ebenfalls einen eigenen, größeren Parser
const largeJsonParser = express.json({ limit: '300kb' });
app.use((req, res, next) => {
  if (req.path.startsWith('/api/me/data/')) return next();
  return (req.path === '/api/me/import/match' ? largeJsonParser : jsonParser)(req, res, next);
});

app.use('/api/events', eventsRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/stats', statsRouter);

// Konten nur, wenn ausdrücklich eingeschaltet (AUTH_ENABLED=true, Konfiguration wird beim Start geprüft)
if (authEnabled()) {
  // Öffentliche Vorschau der freischaltbaren Materialien (ohne Inhalt, ohne Konto)
  app.get('/api/resources', createLimiter({ windowMs: 60_000, max: 30 }), (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({ items: require('./resources/service').teaser() });
  });
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/me/data', require('./routes/userData'));
  app.use('/api/me', require('./routes/me'));
}

app.get('/api/health', (req, res) => res.json({ ok: true, accounts: authEnabled(), linkedin: authEnabled() && require('./auth/linkedin').enabled() }));

// Fehler nie mit Stacktrace an Besucher (Spec 2026-12-08-konten, B19)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err && Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('[fehler]', err && err.message ? err.message.slice(0, 200) : 'unbekannt');
  res.status(status).json({ error: status === 500 ? 'Interner Fehler' : 'Anfrage ungültig' });
});

module.exports = app;
