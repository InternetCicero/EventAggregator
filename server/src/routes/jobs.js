const express = require('express');
const router = express.Router();
const jobsRepo = require('../db/jobsRepo');
const jobTypes = require('../db/jobTypes');
const sectors = require('../db/sectors');
const languages = require('../db/languages');
const vibe = require('../db/vibe');
const { validateJob } = require('../jobs/validateJob');
const { extractJobFromUrl } = require('../scraper/extractFromUrl');
const { createLimiter } = require('../middleware/rateLimit');
const { requireUser } = require('../auth/middleware');
const { authEnabled } = require('../config/assertAuthConfig');

// Spec 2026-12-07-security-haertung (F2)
const MAX_PENDING_SUBMISSIONS = 200;
const linkLimiter = createLimiter({ windowMs: 60_000, max: 10 });
const submitLimiter = createLimiter({ windowMs: 60 * 60_000, max: 10, message: 'Zu viele Einreichungen. Bitte später erneut versuchen.' });

// Öffentliche Sicht auf eine Stelle: Kontakt-E-Mail nur mit Einwilligung
// (AC-15), der Name der einreichenden Person ist reine Moderationsinfo.
function toPublic(job) {
  const { submitter_name: _submitter, contact_email, ...rest } = job;
  return { ...rest, contact_email: job.contact_consent ? contact_email : null };
}

router.get('/meta', (req, res) => {
  res.json({
    jobTypes,
    sectors,
    languages,
    dimensions: vibe.dimensions,
    questions: vibe.questions,
    answerMaxLength: vibe.ANSWER_MAX_LENGTH,
    referrerNoteMaxLength: vibe.REFERRER_NOTE_MAX_LENGTH,
  });
});

// Stellen sind nur mit Konto sichtbar. Ohne Konten-Betrieb (AUTH_ENABLED aus) gibt es keine Anmeldung, dann bleibt alles offen.
const membersOnly = (req, res, next) => (authEnabled() ? requireUser(req, res, next) : next());

// Öffentliche Vorschau ohne Konto: nur grobe Eckdaten, nie Titel, Firma, Links, Kontakt oder Nummer (Spec 2026-12-15-jobs-nur-mit-konto)
const TEASER_LIMIT = 12;
router.get('/teaser', createLimiter({ windowMs: 60_000, max: 30 }), (req, res) => {
  const jobs = jobsRepo.listJobs({ status: 'approved' });
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({
    total: jobs.length,
    items: jobs.slice(0, TEASER_LIMIT).map((j) => ({ job_type: j.job_type, degree_level: j.degree_level, work_mode: j.work_mode, location: j.location })),
  });
});

router.get('/', membersOnly, (req, res) => {
  const { job_type, degree_level, semester, work_mode, paid, language, sector, location, salary_given, search } =
    req.query;
  const jobs = jobsRepo.listJobs({
    status: 'approved',
    job_type,
    degree_level,
    semester,
    work_mode,
    paid,
    language,
    sector,
    location,
    salary_given,
    search,
  });
  res.json(jobs.map(toPublic));
});

router.post('/extract-link', linkLimiter, async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url ist erforderlich' });
  try {
    res.json(await extractJobFromUrl(url));
  } catch (err) {
    res.status(422).json({ error: err.message });
  }
});

router.get('/:id', membersOnly, (req, res) => {
  const job = jobsRepo.getJob(req.params.id);
  if (!job || job.status !== 'approved') return res.status(404).json({ error: 'Nicht gefunden' });
  res.json(toPublic(job));
});

router.post('/', submitLimiter, (req, res) => {
  if (jobsRepo.countPendingSubmissions() >= MAX_PENDING_SUBMISSIONS) {
    return res.status(503).json({ error: 'Gerade können keine Stellen eingereicht werden. Bitte später erneut versuchen.' });
  }
  const { errors, job } = validateJob(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join('. '), errors });

  // Öffentliche Einreichungen sind immer "member"; "admin"/"company" setzt
  // nur der Admin bei der Freigabe (in v2 dann über verifizierte Accounts).
  const id = jobsRepo.createJob({ ...job, source_kind: 'member' }, { status: 'pending' });
  res.status(201).json({ id, status: 'pending', message: 'Stelle eingereicht, wartet auf Freigabe.' });
});

module.exports = { router, toPublic };
