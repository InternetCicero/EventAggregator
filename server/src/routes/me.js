// Eigene Teilnahmen und Statistik (Spec 2026-12-14-teilnahme-xp). Nutzer-Nr. nur aus der Sitzung.
const express = require('express');
const attendance = require('../attendance/service');
const visibility = require('../social/visibility');
const profiles = require('../social/publicProfile');
const attendees = require('../social/attendees');
const moderation = require('../social/moderation');
const connections = require('../social/connections');
const leaderboard = require('../social/leaderboard');
const projects = require('../projects/service');
const recommendations = require('../projects/recommendations');
const { requireSameSite, requireUser } = require('../auth/middleware');
const { createLimiter } = require('../middleware/rateLimit');

const router = express.Router();
router.use(requireSameSite, requireUser, createLimiter({ windowMs: 60_000, max: 60, key: (req) => `me${req.auth.userId}` }));

const wrap = (fn) => (req, res) => {
  try {
    fn(req, res);
  } catch (err) {
    if (err instanceof attendance.RuleError || err instanceof profiles.ProfileError || err instanceof attendees.SocialError || err instanceof moderation.ModerationError || err.status === 400) return res.status(err.status).json({ error: err.message });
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

const eventIdOf = (req) => (/^\d{1,9}$/.test(req.params.eventId) ? Number(req.params.eventId) : 0);
const idRe = /^[a-z0-9]{12}$/;

// Sichtbarkeit und öffentliches Profil (alles privat, bis ausdrücklich freigegeben)
router.get('/visibility', (req, res) => res.json({ ...visibility.get(req.auth.userId), profile: profiles.getOwn(req.auth.userId) }));
router.put('/visibility', wrap((req, res) => res.json(visibility.set(req.auth.userId, req.body || {}))));
router.post('/visibility/asked', (req, res) => res.json(visibility.markAsked(req.auth.userId)));
router.put('/public-profile', wrap((req, res) => res.json({ profile: profiles.upsert(req.auth.userId, req.body || {}), visibility: visibility.get(req.auth.userId) })));
router.delete('/public-profile', (req, res) => {
  profiles.remove(req.auth.userId);
  res.status(204).end();
});
router.get('/profiles/:publicId', (req, res) => {
  const p = profiles.viewByPublicId(req.auth.userId, req.params.publicId);
  if (!p) return res.status(404).json({ error: 'Profil nicht gefunden' });
  res.json(p);
});

// Wer ist dabei, Bestätigung
router.get('/events/:eventId/attendees', wrap((req, res) => res.json(attendees.list(req.auth.userId, eventIdOf(req)))));
router.post('/events/:eventId/attendees/:publicId/confirm', wrap((req, res) => {
  if (!idRe.test(req.params.publicId)) return res.status(404).json({ error: 'Mitglied nicht gefunden' });
  res.json({ ...attendees.confirm(req.auth.userId, eventIdOf(req), req.params.publicId), stats: attendance.stats(req.auth.userId) });
}));

// Melden und Blockieren
router.post('/reports', wrap((req, res) => {
  const { kind, id, reason } = req.body || {};
  res.json(moderation.report(req.auth.userId, kind, typeof id === 'string' ? id : '', reason));
}));
router.get('/blocks', (req, res) => res.json({ items: moderation.listBlocks(req.auth.userId) }));
router.put('/blocks/:publicId', wrap((req, res) => res.json(moderation.block(req.auth.userId, req.params.publicId))));
router.delete('/blocks/:publicId', wrap((req, res) => res.json(moderation.unblock(req.auth.userId, req.params.publicId))));

// Vernetzen und Rangliste
router.get('/connections', (req, res) => res.json(connections.list(req.auth.userId)));
const idParam = (req) => (/^[a-z0-9]{12}$/.test(req.params.publicId) ? req.params.publicId : '');
router.post('/connections/:publicId', wrap((req, res) => res.json(connections.request(req.auth.userId, idParam(req)))));
router.post('/connections/:publicId/accept', wrap((req, res) => res.json(connections.accept(req.auth.userId, idParam(req)))));
router.post('/connections/:publicId/decline', wrap((req, res) => res.json(connections.decline(req.auth.userId, idParam(req)))));
router.delete('/connections/:publicId', wrap((req, res) => res.json(connections.remove(req.auth.userId, idParam(req)))));
router.put('/connections/:publicId/note', wrap((req, res) => res.json(connections.setNote(req.auth.userId, idParam(req), req.body?.note ?? ''))));

// Einladungslinks/QR zum Vernetzen
const invites = require('../social/invites');
const inviteId = (req) => (/^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : 0);
router.post('/invites', wrap((req, res) => res.status(201).json(invites.create(req.auth.userId, req.body || {}))));
router.get('/invites', (req, res) => res.json(invites.list(req.auth.userId)));
router.delete('/invites/:id', wrap((req, res) => res.json(invites.end(req.auth.userId, inviteId(req)))));
router.get('/invites/:token', wrap((req, res) => res.json(invites.preview(req.auth.userId, req.params.token))));
router.post('/invites/:token/redeem', wrap((req, res) => res.json(invites.redeem(req.auth.userId, req.params.token, req.body || {}))));
const memberInvites = require('../social/memberInvites');
router.get('/member-invites', wrap((req, res) => res.json(memberInvites.status(req.auth.userId))));
router.post('/member-invites', wrap((req, res) => res.status(201).json(memberInvites.create(req.auth.userId))));
router.delete('/member-invites/:id', wrap((req, res) => res.json(memberInvites.revoke(req.auth.userId, Number(req.params.id) || 0))));
router.get('/suggestions', (req, res) => res.json(require('../social/suggestions').list(req.auth.userId)));
router.put('/linkedin', wrap((req, res) => res.json(require('../social/network').setLinkedin(req.auth.userId, req.body?.url ?? ''))));
// Kontakte importieren: Abgleich per Hash, „auffindbar“ (Standard aus)
const contactMatch = require('../social/contactMatch');
const matchLimiter = createLimiter({ windowMs: 24 * 3600_000, max: 10, key: (req) => `match:${req.auth.userId}`, message: 'Heute schon oft abgeglichen. Versuche es morgen wieder.' });
router.put('/discoverable', wrap((req, res) => res.json(contactMatch.setDiscoverable(req.auth.userId, req.body?.on === true))));
router.post('/import/match', matchLimiter, wrap((req, res) => res.json(contactMatch.match(req.auth.userId, req.body?.hashes))));
// Warme Wege (J7): über gemeinsame Kontakte vorstellen lassen
const warm = require('../social/warmPaths');
router.put('/reachable', wrap((req, res) => res.json(warm.setReachable(req.auth.userId, req.body?.on === true))));
router.get('/profiles/:publicId/paths', wrap((req, res) => res.json(warm.paths(req.auth.userId, idParam(req)))));
router.get('/introduction-requests', (req, res) => res.json(warm.listFor(req.auth.userId)));
router.post('/introduction-requests', wrap((req, res) => {
  const { introducer, target, reason, note } = req.body || {};
  res.status(201).json(warm.request(req.auth.userId, typeof introducer === 'string' ? introducer : '', typeof target === 'string' ? target : '', { reason, note: typeof note === 'string' ? note : '' }));
}));
router.post('/introduction-requests/:id/accept', wrap((req, res) => res.json(warm.respond(req.auth.userId, Number(req.params.id) || 0, true))));
router.post('/introduction-requests/:id/decline', wrap((req, res) => res.json(warm.respond(req.auth.userId, Number(req.params.id) || 0, false))));
// Vorstellen („Intro“)
const intros = require('../social/introductions');
router.get('/introductions', (req, res) => res.json(intros.listFor(req.auth.userId)));
router.post('/introductions', wrap((req, res) => {
  const { a, b, reason, note } = req.body || {};
  res.status(201).json(intros.create(req.auth.userId, typeof a === 'string' ? a : '', typeof b === 'string' ? b : '', { reason, note: typeof note === 'string' ? note : '' }));
}));
const introId = (req) => (/^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : 0);
router.post('/introductions/:id/accept', wrap((req, res) => res.json(intros.respond(req.auth.userId, introId(req), true))));
router.post('/introductions/:id/decline', wrap((req, res) => res.json(intros.respond(req.auth.userId, introId(req), false))));
router.get('/leaderboard', (req, res) => {
  const r = leaderboard.board(req.auth.userId, { scope: req.query.scope || 'alle', period: req.query.period || 'woche' });
  if (!r) return res.status(400).json({ error: 'Ungültige Auswahl' });
  res.json(r);
});

// Erfahrungssignal für die Job-Passung (nur die eigenen Daten, nur an die eigene Sitzung)
router.get('/signals', (req, res) => {
  const userId = req.auth.userId;
  const done = projects.doneProjects(userId);
  res.json({
    level: require('../xp/ledger').summary(userId).level,
    doneProjects: done.map(({ category, skills }) => ({ category, skills })),
    recommendations: recommendations.approvedFor(userId).length,
  });
});

// Geschützte Ressourcen
const resources = require('../resources/service');
router.get('/resources', (req, res) => res.json(resources.list(req.auth.userId)));
router.post('/resources/:rid/unlock', wrap((req, res) => res.json(resources.unlock(req.auth.userId, req.params.rid))));
router.get('/resources/:rid/content', wrap((req, res) => {
  const c = resources.content(req.auth.userId, req.params.rid);
  if (c.type === 'link') return res.json(c);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.download(c.path, c.name);
}));

// Projekte und Empfehlungen
const projectId = (req) => (/^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : 0);
router.get('/projects', (req, res) => res.json(projects.list(req.auth.userId, { scope: req.query.scope, category: req.query.category, format: req.query.format })));
router.post('/projects', wrap((req, res) => res.status(201).json(projects.create(req.auth.userId, req.body || {}))));
router.get('/projects/:id', wrap((req, res) => {
  const id = projectId(req);
  res.json({ ...projects.detail(req.auth.userId, id), candidates: recommendations.candidates(req.auth.userId, id) });
}));
router.post('/projects/:id/apply', wrap((req, res) => res.json(projects.apply(req.auth.userId, projectId(req)))));
router.post('/projects/:id/leave', wrap((req, res) => res.json(projects.leave(req.auth.userId, projectId(req)))));
for (const action of ['accept', 'decline']) router.post(`/projects/:id/members/:publicId/${action}`, wrap((req, res) => res.json(projects.decide(req.auth.userId, projectId(req), idParam(req), action === 'accept'))));
for (const action of ['start', 'close', 'complete']) router.post(`/projects/:id/${action}`, wrap((req, res) => res.json(projects.setStatus(req.auth.userId, projectId(req), action))));
router.post('/projects/:id/confirm', wrap((req, res) => res.json(projects.confirmCompletion(req.auth.userId, projectId(req)))));
router.post('/projects/:id/recommendations', wrap((req, res) => {
  const { recipient, text } = req.body || {};
  res.status(201).json(recommendations.write(req.auth.userId, projectId(req), typeof recipient === 'string' ? recipient : '', typeof text === 'string' ? text : ''));
}));
router.get('/recommendations', (req, res) => res.json(recommendations.list(req.auth.userId)));
for (const action of ['approve', 'decline']) router.post(`/recommendations/:id/${action}`, wrap((req, res) => res.json(recommendations.respond(req.auth.userId, projectId(req), action === 'approve'))));
router.delete('/recommendations/:id', wrap((req, res) => res.json(recommendations.withdraw(req.auth.userId, projectId(req)))));

module.exports = router;
