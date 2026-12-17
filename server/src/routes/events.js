const express = require('express');
const multer = require('multer');
const router = express.Router();
const eventsRepo = require('../db/eventsRepo');
const categories = require('../db/categories');
const formats = require('../db/formats');
const { extractFromUrl } = require('../scraper/extractFromUrl');
const { extractTextFromImage } = require('../scraper/extractFromImage');
const { inferFormat } = require('../scraper/classify');
const { createLimiter, createConcurrencyGate } = require('../middleware/rateLimit');
const { inspectImage, MAX_BYTES } = require('../net/imageGuard');
const { checkEventFields } = require('../lib/fieldLimits');
const { normalizeHttpUrl } = require('../lib/url');

// Spec 2026-12-07-security-haertung (F2): Begrenzungen für anonyme Endpunkte
const MAX_PENDING_SUBMISSIONS = 200;
const linkLimiter = createLimiter({ windowMs: 60_000, max: 10 });
const imageLimiter = createLimiter({ windowMs: 60_000, max: 5 });
const submitLimiter = createLimiter({ windowMs: 60 * 60_000, max: 10, message: 'Zu viele Einreichungen. Bitte später erneut versuchen.' });
const ocrGate = createConcurrencyGate(2);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 5 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Nur Bilddateien sind erlaubt'));
    cb(null, true);
  },
});

router.get('/categories', (req, res) => {
  res.json(categories);
});

router.get('/formats', (req, res) => {
  res.json(formats);
});

router.get('/tags', (req, res) => {
  res.json(eventsRepo.listAllTags());
});

// Lokales Datum JJJJ-MM-TT (nicht UTC), damit Events von heute bis
// Mitternacht sichtbar bleiben
function todayIso(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Kürzlich beendete Events (Standard 14 Tage, höchstens 60 wie bei "war dabei"), neueste zuerst.
// Dient dem nachträglichen Eintragen einer Teilnahme; muss vor '/:id' stehen.
router.get('/recent', (req, res) => {
  const { category, format, tag, search } = req.query;
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 1), 60);
  const now = new Date();
  const past = new Date(now);
  past.setDate(past.getDate() - days);
  const events = eventsRepo.listEvents({ status: 'approved', category, format, tag, search, endedFrom: todayIso(past), endedBefore: todayIso(now) });
  res.json(events);
});

router.get('/', (req, res) => {
  const { category, format, tag, to, search, ort } = req.query;
  // Ohne eigenen Zeitraum nur laufende und kommende Events zeigen
  const from = req.query.from || todayIso();
  const events = eventsRepo.listEvents({ status: 'approved', category, format, tag, ort, from, to, search });
  res.json(events);
});

router.get('/:id', (req, res) => {
  const event = eventsRepo.getEvent(req.params.id);
  if (!event || event.status !== 'approved') return res.status(404).json({ error: 'Nicht gefunden' });
  res.json(event);
});

router.post('/extract-link', linkLimiter, async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'url ist erforderlich' });
  try {
    const result = await extractFromUrl(url);
    res.json(result);
  } catch (err) {
    res.status(422).json({ error: err.message });
  }
});

router.post('/extract-image', imageLimiter, (req, res) => {
  upload.single('image')(req, res, async (uploadErr) => {
    if (uploadErr) {
      const tooBig = uploadErr.code === 'LIMIT_FILE_SIZE';
      return res.status(tooBig ? 413 : 400).json({ error: tooBig ? 'Das Bild ist zu groß (höchstens 5 MB)' : uploadErr.message });
    }
    if (!req.file) return res.status(400).json({ error: 'Bilddatei ist erforderlich (Feld "image")' });
    try {
      inspectImage(req.file.buffer); // Dateityp an den Bytes, Größe und Pixelzahl
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    const release = ocrGate.acquire();
    if (!release) {
      res.set('Retry-After', '10');
      return res.status(429).json({ error: 'Die Texterkennung ist gerade ausgelastet. Bitte gleich erneut versuchen.' });
    }
    try {
      const text = await extractTextFromImage(req.file.buffer);
      res.json({ text });
    } catch {
      res.status(500).json({ error: 'Texterkennung fehlgeschlagen' });
    } finally {
      release();
    }
  });
});

router.post('/', submitLimiter, (req, res) => {
  if (eventsRepo.countPendingSubmissions() >= MAX_PENDING_SUBMISSIONS) {
    return res.status(503).json({ error: 'Gerade können keine Events eingereicht werden. Bitte später erneut versuchen.' });
  }
  const { title, description, category, format, start_date, end_date, location, url, tags, submitter_name } =
    req.body;

  if (!title || !category || !start_date) {
    return res.status(400).json({ error: 'title, category und start_date sind erforderlich' });
  }
  if (!categories.includes(category)) {
    return res.status(400).json({ error: 'Ungültige Kategorie' });
  }
  const lengthErrors = checkEventFields(req.body);
  if (lengthErrors.length) return res.status(400).json({ error: lengthErrors.join('. '), errors: lengthErrors });
  if (url && normalizeHttpUrl(url) === null) {
    return res.status(400).json({ error: 'Der Link muss mit http:// oder https:// beginnen' });
  }
  if (format && !formats.some((f) => f.value === format)) {
    return res.status(400).json({ error: 'Ungültiges Format' });
  }

  // Quellenübergreifende Duplikate: eindeutige abweisen, mögliche markieren.
  const hit = eventsRepo.findDuplicateCandidate({ title, start_date, location, source: 'manual' });
  if (hit && hit.level === 'duplicate') {
    const { id: existingId, title: existingTitle, source: existingSource } = hit.event;
    return res.status(409).json({
      error: `Dieses Event ist bereits vorhanden: „${existingTitle}“ (${existingSource === 'manual' ? 'manuell eingereicht' : existingSource}).`,
      duplicate: { id: existingId, title: existingTitle, source: existingSource },
    });
  }

  const id = eventsRepo.createEvent({
    duplicate_of: hit ? hit.event.id : null,
    title,
    description,
    category,
    // Wenn nicht explizit angegeben, aus dem Ort raten (z.B. "Online via Zoom").
    format: format || inferFormat(location),
    start_date,
    end_date,
    location,
    url,
    tags,
    submitter_name,
    source: 'manual',
    status: 'pending',
  });

  res.status(201).json({ id, status: 'pending', message: 'Event eingereicht, wartet auf Freigabe.' });
});

module.exports = router;
