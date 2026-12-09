const express = require('express');
const router = express.Router();
const adminAuth = require('../middleware/adminAuth');
const eventsRepo = require('../db/eventsRepo');
const sourcesRepo = require('../db/sourcesRepo');
const jobsRepo = require('../db/jobsRepo');
const companiesRepo = require('../db/companiesRepo');
const { validateJob } = require('../jobs/validateJob');
const { runSource, runAllActiveSources } = require('../scraper/runSource');
const { validateSourcePagination } = require('../scraper/validateSource');
const db = require('../db/index');
const statsRepo = require('../db/statsRepo');
const { parseStatsQuery } = require('../stats/range');
const { normalizeHttpUrl } = require('../lib/url');
const { checkEventFields } = require('../lib/fieldLimits');

router.use(adminAuth);
if (require('../config/assertAuthConfig').authEnabled()) router.use('/access', require('../auth/middleware').requireSameSite, require('./adminAccess'));

router.get('/stats', (req, res) => {
  const q = parseStatsQuery(req.query);
  if (q.error) return res.status(400).json({ error: q.error });
  res.json(statsRepo.getDashboard(q));
});

// Tageswerte als CSV (nur Aggregate). ";" und Dezimalkomma, damit deutsches Excel es direkt öffnet.
router.get('/stats.csv', (req, res) => {
  const q = parseStatsQuery(req.query);
  if (q.error) return res.status(400).json({ error: q.error });
  const data = statsRepo.getDashboard({ ...q, granularity: 'day' });
  const num = (n) => String(n).replace('.', ',');
  const lines = ['Datum;Besucher;Aufrufe;Aufrufe je Besucher;Verweildauer in Sekunden'];
  for (const d of data.perDay) {
    lines.push([d.day, d.visitors, d.views, num(d.visitors ? Math.round((d.views / d.visitors) * 10) / 10 : 0), d.avgSeconds].join(';'));
  }
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="statistik-${data.from}_${data.to}.csv"`);
  res.send('\uFEFF' + lines.join('\r\n') + '\r\n');
});

router.get('/events', (req, res) => {
  const status = req.query.status || 'pending';
  const onlyDuplicates = req.query.duplicates === '1';
  const events = eventsRepo.listEvents({ status, onlyDuplicates });
  res.json(events);
});

function parseIds(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return { error: 'ids muss ein nicht-leeres Array sein' };
  const numericIds = ids.map(Number).filter(Number.isInteger);
  if (numericIds.length !== ids.length) return { error: 'ids enthält ungültige Werte' };
  return { ids: numericIds };
}

const BULK_ACTIONS = {
  approve: (ids) => eventsRepo.bulkUpdateStatus(ids, 'approved'),
  reject: (ids) => eventsRepo.bulkUpdateStatus(ids, 'rejected'),
  delete: (ids) => eventsRepo.bulkDelete(ids),
};

const MERGE_ERRORS = {
  not_found: 'Event nicht gefunden',
  not_marked: 'Nicht als Duplikat markiert',
  event_rejected: 'Das Event ist bereits abgelehnt',
  original_missing: 'Das Original existiert nicht mehr (Markierung wurde entfernt)',
  original_rejected: 'Das Original ist abgelehnt',
  original_not_approved: 'Original zuerst freigeben, sonst verschwindet das Event aus der öffentlichen Liste',
};

// Sammelaktionen mit Einzelergebnis: erlaubte Events werden bearbeitet, die
// übrigen mit Grund gemeldet.
function bulkMerge(ids) {
  const skipped = [];
  let affected = 0;
  for (const id of ids) {
    const result = eventsRepo.mergeEvent(id);
    if (result.ok) {
      affected++;
    } else {
      const event = eventsRepo.getEvent(id);
      skipped.push({ id, title: event ? event.title : null, reason: MERGE_ERRORS[result.error] || result.error });
    }
  }
  return { affected, skipped };
}

function bulkNotDuplicate(ids) {
  let affected = 0;
  for (const id of ids) if (eventsRepo.clearDuplicate(id)) affected++;
  return { affected, skipped: [] };
}

router.post('/events/bulk', (req, res) => {
  const { ids, action } = req.body;

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: 'ids muss ein nicht-leeres Array sein' });
  }
  const numericIds = ids.map(Number).filter(Number.isInteger);
  if (numericIds.length !== ids.length) {
    return res.status(400).json({ error: 'ids enthält ungültige Werte' });
  }
  if (action === 'merge' || action === 'not-duplicate') {
    const result = action === 'merge' ? bulkMerge(numericIds) : bulkNotDuplicate(numericIds);
    return res.json({ ok: true, ...result });
  }
  const handler = BULK_ACTIONS[action];
  if (!handler) {
    return res.status(400).json({
      error: `action muss eine von ${[...Object.keys(BULK_ACTIONS), 'merge', 'not-duplicate'].join(', ')} sein`,
    });
  }

  const affected = handler(numericIds);
  res.json({ ok: true, affected });
});

router.post('/events/:id/merge', (req, res) => {
  const result = eventsRepo.mergeEvent(Number(req.params.id));
  if (result.ok) return res.json({ ok: true, into: result.into });
  const status = result.error === 'not_found' ? 404 : 409;
  res.status(status).json({ error: MERGE_ERRORS[result.error] || result.error, code: result.error });
});

router.post('/events/:id/not-duplicate', (req, res) => {
  const id = Number(req.params.id);
  if (!eventsRepo.getEvent(id)) return res.status(404).json({ error: MERGE_ERRORS.not_found, code: 'not_found' });
  eventsRepo.clearDuplicate(id);
  res.json({ ok: true });
});

router.post('/events/:id/approve', (req, res) => {
  eventsRepo.updateEventStatus(req.params.id, 'approved');
  res.json({ ok: true });
});

router.post('/events/:id/reject', (req, res) => {
  eventsRepo.updateEventStatus(req.params.id, 'rejected');
  res.json({ ok: true });
});

router.delete('/events/:id', (req, res) => {
  eventsRepo.deleteEvent(req.params.id);
  res.json({ ok: true });
});

router.put('/events/:id', (req, res) => {
  const { title, description, category, format, start_date, end_date, location, url, tags } = req.body;
  const lengthErrors = checkEventFields(req.body);
  if (lengthErrors.length) return res.status(400).json({ error: lengthErrors.join('. '), errors: lengthErrors });
  if (url && normalizeHttpUrl(url) === null) {
    return res.status(400).json({ error: 'Der Link muss mit http:// oder https:// beginnen' });
  }
  const stmt = db.prepare(`
    UPDATE events SET title=@title, description=@description, category=@category, format=@format,
      start_date=@start_date, end_date=@end_date, location=@location, url=@url,
      updated_at=datetime('now')
    WHERE id=@id
  `);
  stmt.run({
    id: req.params.id,
    title,
    description,
    category,
    format: format || null,
    start_date,
    end_date: end_date || null,
    location,
    url,
  });
  if (tags) eventsRepo.setEventTags(req.params.id, tags);
  res.json({ ok: true });
});

// Jobs & Praktika
router.get('/jobs', (req, res) => {
  const status = req.query.status || 'pending';
  res.json(jobsRepo.listJobs({ status }));
});

router.get('/jobs/:id', (req, res) => {
  const job = jobsRepo.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Stelle nicht gefunden' });
  res.json(job);
});

router.put('/jobs/:id', (req, res) => {
  if (!jobsRepo.getJob(req.params.id)) return res.status(404).json({ error: 'Stelle nicht gefunden' });
  const { errors, job } = validateJob(req.body || {}, { requireConsent: false });
  const companyId = req.body.company_id ? Number(req.body.company_id) : null;
  if (companyId && !companiesRepo.getCompany(companyId)) errors.push('Firma nicht gefunden');
  if (errors.length) return res.status(400).json({ error: errors.join('. '), errors });
  jobsRepo.updateJob(req.params.id, { ...job, company_id: companyId });
  res.json({ ok: true });
});

const JOB_BULK_ACTIONS = {
  approve: (ids) => jobsRepo.bulkUpdateStatus(ids, 'approved'),
  reject: (ids) => jobsRepo.bulkUpdateStatus(ids, 'rejected'),
  delete: (ids) => jobsRepo.bulkDelete(ids),
};

router.post('/jobs/bulk', (req, res) => {
  const { ids, error } = parseIds(req.body.ids);
  if (error) return res.status(400).json({ error });
  const handler = JOB_BULK_ACTIONS[req.body.action];
  if (!handler) {
    return res.status(400).json({ error: `action muss eine von ${Object.keys(JOB_BULK_ACTIONS).join(', ')} sein` });
  }
  res.json({ ok: true, affected: handler(ids) });
});

// Firmen CRUD
router.get('/companies', (req, res) => {
  res.json(companiesRepo.listCompanies());
});

router.post('/companies', (req, res) => {
  const { errors, company } = companiesRepo.normalize(req.body || {});
  if (!errors.length && companiesRepo.findByName(company.name)) errors.push('Firma existiert bereits');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  res.status(201).json({ id: companiesRepo.createCompany(company) });
});

router.put('/companies/:id', (req, res) => {
  if (!companiesRepo.getCompany(req.params.id)) return res.status(404).json({ error: 'Firma nicht gefunden' });
  const { errors, company } = companiesRepo.normalize(req.body || {});
  const existing = company.name && companiesRepo.findByName(company.name);
  if (existing && existing.id !== Number(req.params.id)) errors.push('Firma existiert bereits');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  companiesRepo.updateCompany(req.params.id, company);
  res.json({ ok: true });
});

router.delete('/companies/:id', (req, res) => {
  companiesRepo.deleteCompany(req.params.id);
  res.json({ ok: true });
});

// Sources CRUD
router.get('/sources', (req, res) => {
  res.json(sourcesRepo.listSources());
});

router.post('/sources', (req, res) => {
  const errors = validateSourcePagination(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join('. '), errors });
  const id = sourcesRepo.createSource(req.body);
  res.status(201).json({ id });
});

router.put('/sources/:id', (req, res) => {
  const existing = sourcesRepo.getSource(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Quelle nicht gefunden' });
  const errors = validateSourcePagination(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: errors.join('. '), errors });
  sourcesRepo.updateSource(req.params.id, req.body);
  res.json({ ok: true });
});

router.delete('/sources/:id', (req, res) => {
  sourcesRepo.deleteSource(req.params.id);
  res.json({ ok: true });
});

router.post('/sources/:id/run', async (req, res) => {
  const source = sourcesRepo.getSource(req.params.id);
  if (!source) return res.status(404).json({ error: 'Quelle nicht gefunden' });
  try {
    const result = await runSource(source);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sources/run-all', async (req, res) => {
  const results = await runAllActiveSources();
  res.json(results);
});

module.exports = router;
