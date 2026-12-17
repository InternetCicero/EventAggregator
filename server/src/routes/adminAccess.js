// Admin: Zugangscodes und Konten verwalten (Spec 2026-12-08-konten, AC-11, B24). Liegt hinter adminAuth (siehe admin.js).
const express = require('express');
const db = require('../db/index');
const accessCodes = require('../auth/accessCodes');
const users = require('../auth/users');
const sessions = require('../auth/sessions');
const { logSecurity } = require('../auth/securityLog');
const moderation = require('../social/moderation');
const memberInvites = require('../social/memberInvites');

const router = express.Router();
const DAY = 86_400_000;
const idOf = (req) => {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

router.get('/codes', (req, res) => res.json(accessCodes.list()));

router.post('/codes', (req, res) => {
  const { label, maxUses = null, expiresInDays = null } = req.body || {};
  try {
    const expiresAt = expiresInDays === null ? null : Date.now() + Number(expiresInDays) * DAY;
    if (expiresInDays !== null && (!Number.isInteger(Number(expiresInDays)) || Number(expiresInDays) < 1 || Number(expiresInDays) > 3650)) throw new Error('Laufzeit: 1 bis 3650 Tage');
    const created = accessCodes.createCode({ label, maxUses: maxUses === null ? null : Number(maxUses), expiresAt });
    logSecurity('code_created', { ip: req.ip, detail: `Code ${created.id}` });
    res.status(201).json({ ...created, hinweis: 'Der Code wird nur jetzt angezeigt und ist nicht wiederherstellbar.' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/codes/:id/revoke', (req, res) => {
  const id = idOf(req);
  if (!id || !accessCodes.revoke(id)) return res.status(404).json({ error: 'Code nicht gefunden oder bereits widerrufen' });
  logSecurity('code_revoked', { ip: req.ip, detail: `Code ${id}` });
  res.json({ ok: true });
});

router.get('/users', (req, res) => res.json(users.listMasked()));

router.post('/users/:id/disable', (req, res) => {
  const id = idOf(req);
  if (!id || !users.getById(id)) return res.status(404).json({ error: 'Konto nicht gefunden' });
  users.setStatus(id, 'disabled');
  sessions.destroyAll(id);
  logSecurity('user_disabled', { ip: req.ip, userId: id });
  res.json({ ok: true });
});

router.post('/users/:id/enable', (req, res) => {
  const id = idOf(req);
  const user = id && users.getById(id);
  if (!user) return res.status(404).json({ error: 'Konto nicht gefunden' });
  users.setStatus(id, user.activated_at ? 'active' : 'pending');
  logSecurity('user_enabled', { ip: req.ip, userId: id });
  res.json({ ok: true });
});

router.put('/users/:id/invite-quota', (req, res) => {
  const id = idOf(req);
  try {
    if (!id || !memberInvites.setQuota(id, Number(req.body?.quota))) return res.status(404).json({ error: 'Konto nicht gefunden' });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message });
  }
  logSecurity('invite_quota_set', { ip: req.ip, userId: id });
  res.json({ ok: true });
});

router.post('/users/:id/invites/revoke', (req, res) => {
  const id = idOf(req);
  if (!id || !users.getById(id)) return res.status(404).json({ error: 'Konto nicht gefunden' });
  const n = memberInvites.revokeOpen(id);
  logSecurity('invites_revoked', { ip: req.ip, userId: id, detail: `${n} offene Einladungen gesperrt` });
  res.json({ revoked: n });
});

router.delete('/users/:id', (req, res) => {
  const id = idOf(req);
  if (!id || !users.deleteUser(id)) return res.status(404).json({ error: 'Konto nicht gefunden' });
  logSecurity('user_deleted', { ip: req.ip, detail: `Konto ${id}` });
  res.status(204).end();
});

router.get('/reports', (req, res) => res.json(moderation.listReports()));
router.post('/reports/:id/handle', (req, res) => {
  const id = idOf(req);
  if (!id || !moderation.handleReport(id)) return res.status(404).json({ error: 'Meldung nicht gefunden oder schon bearbeitet' });
  res.json({ ok: true });
});
router.post('/profiles/:publicId/hide', (req, res) => {
  if (!moderation.setHidden(req.params.publicId, true)) return res.status(404).json({ error: 'Profil nicht gefunden' });
  logSecurity('profile_hidden', { ip: req.ip, detail: 'Profil ausgeblendet' });
  res.json({ ok: true });
});
router.post('/profiles/:publicId/unhide', (req, res) => {
  if (!moderation.setHidden(req.params.publicId, false)) return res.status(404).json({ error: 'Profil nicht gefunden' });
  logSecurity('profile_unhidden', { ip: req.ip, detail: 'Profil wieder sichtbar' });
  res.json({ ok: true });
});

for (const action of ['hide', 'unhide']) {
  router.post(`/projects/:id/${action}`, (req, res) => {
    const id = /^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : 0;
    if (!id || !require('../projects/service').setHidden(id, action === 'hide')) return res.status(404).json({ error: 'Projekt nicht gefunden' });
    logSecurity(`project_${action}`, { ip: req.ip, detail: `Projekt ${id}` });
    res.json({ ok: true });
  });
}

router.get('/resources', (req, res) => res.json(require('../resources/service').stats()));

router.get('/log', (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
  res.json(db.prepare('SELECT id, at, kind, user_id, ip_trunc, detail FROM security_log ORDER BY id DESC LIMIT ?').all(limit));
});

// Hinweise für den Betreiber: Häufungen in den letzten 24 Stunden
router.get('/alerts', (req, res) => {
  const since = Date.now() - DAY;
  const rows = db
    .prepare(
      `SELECT kind, COUNT(*) AS n FROM security_log WHERE at > ? AND kind IN ('login_fail', 'code_fail', 'mail_failed', 'mail_cap_reached', 'code_guessing_suspected') GROUP BY kind`,
    )
    .all(since);
  res.json(Object.fromEntries(rows.map((r) => [r.kind, r.n])));
});

module.exports = router;
