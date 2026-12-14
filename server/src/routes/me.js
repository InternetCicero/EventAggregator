// Eigene Teilnahmen und Statistik (Spec 2026-12-14-teilnahme-xp). Nutzer-Nr. nur aus der Sitzung.
const express = require('express');
const attendance = require('../attendance/service');
const { requireSameSite, requireUser } = require('../auth/middleware');
const { createLimiter } = require('../middleware/rateLimit');

const router = express.Router();
router.use(requireSameSite, requireUser, createLimiter({ windowMs: 60_000, max: 60, key: (req) => `me${req.auth.userId}` }));

const wrap = (fn) => (req, res) => {
  try {
    fn(req, res);
  } catch (err) {
    if (err instanceof attendance.RuleError) return res.status(err.status).json({ error: err.message });
    throw err;
  }
};

router.get('/attendance', (req, res) => res.json({ items: attendance.list(req.auth.userId) }));
router.put('/attendance/:eventId', wrap((req, res) => {
  const eventId = /^\d{1,9}$/.test(req.params.eventId) ? Number(req.params.eventId) : 0;
  const { status, proof } = req.body || {};
  res.json({ ok: true, ...attendance.set(req.auth.userId, eventId, { status, proof }), stats: attendance.stats(req.auth.userId) });
}));
router.delete('/attendance/:eventId', wrap((req, res) => {
  const eventId = /^\d{1,9}$/.test(req.params.eventId) ? Number(req.params.eventId) : 0;
  attendance.remove(req.auth.userId, eventId);
  res.status(204).end();
}));
router.get('/stats', (req, res) => res.json(attendance.stats(req.auth.userId)));

module.exports = router;
