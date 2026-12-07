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

const app = express();

// Hinter nginx (127.0.0.1) kommt die echte Client-IP aus X-Forwarded-For; sie wird nur
// kurz für die Tageskennung der Statistik gebraucht und nie gespeichert.
app.set('trust proxy', 'loopback');

// Die Seite spricht die API über denselben Ursprung an (nginx bzw. Vite-Proxy): CORS nur auf ausdrücklichen Wunsch
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
if (corsOrigins.length) app.use(cors({ origin: corsOrigins }));

app.use(securityHeaders);
app.use('/api', createLimiter({ windowMs: 60_000, max: 300 })); // Auffangnetz für alles
app.use(express.json({ limit: '100kb' }));

app.use('/api/events', eventsRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/stats', statsRouter);

app.get('/api/health', (req, res) => res.json({ ok: true }));

module.exports = app;
