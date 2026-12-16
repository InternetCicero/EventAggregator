// Konten: Registrieren, Anmelden, Abmelden, Konto ansehen, exportieren, löschen (Spec 2026-12-08-konten).
const express = require('express');
const { createLimiter, createFailureCounter, ipKey } = require('../middleware/rateLimit');
const { normalizeEmail, decryptField } = require('../auth/crypto');
const accessCodes = require('../auth/accessCodes');
const users = require('../auth/users');
const sessions = require('../auth/sessions');
const { issueChallenge, verifyChallenge, CODE_TTL_MS } = require('../auth/authService');
const { requireSameSite, requireUser } = require('../auth/middleware');
const { SESSION_COOKIE, CHALLENGE_COOKIE, parseCookies, setCookie, clearCookie } = require('../auth/cookies');
const { logSecurity } = require('../auth/securityLog');
const userData = require('../auth/userData');
const attendance = require('../attendance/service');
const db = require('../db/index');

const router = express.Router();
const GENERIC = { ok: true, message: 'Wenn die Angaben stimmen, ist in Kürze ein Code unterwegs. Er gilt 10 Minuten.' };
const BAD_CODE = 'Code ungültig oder abgelaufen.';
const TOO_MANY = 'Zu viele Fehlversuche. Bitte später erneut versuchen.';

// Falsche Zugangscodes: je IP und zusätzlich global (verteiltes Raten, B1); falsche Einmalcodes je IP
const accessFailuresIp = createFailureCounter({ windowMs: 15 * 60_000, max: 10 });
const accessFailuresGlobal = createFailureCounter({ windowMs: 60 * 60_000, max: 100 });
const verifyFailures = createFailureCounter({ windowMs: 15 * 60_000, max: 10 });
const registerLimit = createLimiter({ windowMs: 60 * 60_000, max: 5 });
const loginRequestLimit = createLimiter({ windowMs: 60 * 60_000, max: 20 });

router.use(requireSameSite);

const blocked = (res, counter, key) => {
  res.set('Retry-After', String(counter.retryAfter(key) || 60));
  return res.status(429).json({ error: TOO_MANY });
};
const challengeCookie = (res, requestId) => setCookie(res, CHALLENGE_COOKIE(), requestId, { maxAgeSeconds: Math.floor(CODE_TTL_MS / 1000), sameSite: 'Strict' });
const presented = (req) => parseCookies(req.headers.cookie)[CHALLENGE_COOKIE()] || null;

router.post('/register', registerLimit, (req, res) => {
  const { email: rawEmail, accessCode, consent, ageConfirmed } = req.body || {};
  const email = normalizeEmail(rawEmail);
  if (!email) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse angeben.' });
  if (consent !== true || ageConfirmed !== true) {
    return res.status(400).json({ error: 'Bitte Datenschutzerklärung und Nutzungsregeln bestätigen und bestätigen, dass Sie mindestens 16 Jahre alt sind.' });
  }
  if (accessFailuresIp.isBlocked(ipKey(req.ip))) return blocked(res, accessFailuresIp, ipKey(req.ip));
  if (accessFailuresGlobal.isBlocked('global')) return blocked(res, accessFailuresGlobal, 'global');

  const code = accessCodes.findUsable(accessCode);
  if (!code) {
    accessFailuresIp.recordFailure(ipKey(req.ip));
    accessFailuresGlobal.recordFailure('global');
    logSecurity('code_fail', { ip: req.ip, detail: 'Zugangscode ungültig' });
    if (accessFailuresGlobal.isBlocked('global')) logSecurity('code_guessing_suspected', { ip: req.ip, detail: 'globale Grenze für falsche Zugangscodes erreicht' });
    return res.status(400).json({ error: 'Zugangscode ungültig oder abgelaufen.' });
  }

  const now = Date.now();
  let user = users.findByEmail(email);
  let target = null;
  if (!user) {
    const id = users.createPending({ email, code, consentAt: now, now });
    target = { user: { id }, purpose: 'register', accessCodeId: code.id };
  } else if (user.status === 'pending') {
    users.refreshPending(user.id, { code, consentAt: now });
    target = { user, purpose: 'register', accessCodeId: code.id };
  } else if (user.status === 'active') {
    target = { user, purpose: 'login' }; // schon Mitglied: stattdessen ein Anmelde-Code, nach außen gleiche Antwort
  } // gesperrt: Attrappe, keine Mail
  const { requestId } = issueChallenge({ email, target, presentedRequestId: presented(req), ip: req.ip, now });
  logSecurity('register_requested', { ip: req.ip });
  challengeCookie(res, requestId);
  res.status(202).json(GENERIC);
});

router.post('/login/request', loginRequestLimit, (req, res) => {
  const email = normalizeEmail((req.body || {}).email);
  if (!email) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse angeben.' });
  const user = users.findByEmail(email);
  const target = user && user.status === 'active' ? { user, purpose: 'login' } : null;
  const { requestId } = issueChallenge({ email, target, presentedRequestId: presented(req), ip: req.ip });
  logSecurity('login_requested', { ip: req.ip });
  challengeCookie(res, requestId);
  res.status(202).json(GENERIC);
});

router.post('/login/verify', (req, res) => {
  if (verifyFailures.isBlocked(ipKey(req.ip))) return blocked(res, verifyFailures, ipKey(req.ip));
  const { code, remember } = req.body || {};
  const requestId = presented(req);
  const result = verifyChallenge({ requestId, code });
  if (!result.ok) {
    verifyFailures.recordFailure(ipKey(req.ip));
    logSecurity('login_fail', { ip: req.ip, userId: result.userId ?? null, detail: result.reason });
    const message = result.reason === 'zugangscode_nicht_mehr_gueltig' ? 'Der Zugangscode ist nicht mehr gültig. Bitte wenden Sie sich an den Betreiber.' : BAD_CODE;
    return res.status(400).json({ error: message });
  }
  const oldSession = parseCookies(req.headers.cookie)[SESSION_COOKIE()];
  if (oldSession) sessions.destroy(oldSession); // eine vorgelegte Sitzung endet mit der neuen Anmeldung (Fixation)
  const session = sessions.create(result.userId, { persistent: remember !== false, userAgent: req.get('user-agent') || '', ip: req.ip });
  setCookie(res, SESSION_COOKIE(), session.token, { maxAgeSeconds: session.maxAgeSeconds });
  clearCookie(res, CHALLENGE_COOKIE(), 'Strict');
  logSecurity(result.purpose === 'register' ? 'register_ok' : 'login_ok', { ip: req.ip, userId: result.userId });
  res.json({ ok: true });
});

// „Mit LinkedIn anmelden“ (Stufe J4): nur für bestehende Konten; Verknüpfen im angemeldeten Konto
const linkedin = require('../auth/linkedin');
const LINKEDIN_COOKIE = () => (process.env.AUTH_COOKIE_SECURE === 'off' ? 'lnkd' : '__Host-lnkd');
const linkedinLimit = createLimiter({ windowMs: 60 * 60_000, max: 30 });
const sessionUser = (req) => sessions.find(parseCookies(req.headers.cookie)[SESSION_COOKIE()]);
const back = (res, path, code) => res.redirect(302, `${path}?linkedin=${code}`);

router.get('/linkedin/start', linkedinLimit, (req, res) => {
  if (!linkedin.enabled()) return res.status(404).json({ error: 'Nicht verfügbar' });
  const mode = req.query.mode === 'link' ? 'link' : 'login';
  const user = sessionUser(req);
  if (mode === 'link' && !user) return back(res, '/anmelden', 'anmelden');
  const { state, sealed } = linkedin.newState({ mode, userId: mode === 'link' ? user.userId : null });
  setCookie(res, LINKEDIN_COOKIE(), sealed, { maxAgeSeconds: Math.floor(linkedin.STATE_TTL_MS / 1000), sameSite: 'Lax' }); // Lax: kommt beim Rücksprung von LinkedIn mit
  res.redirect(302, linkedin.authorizeUrl(state));
});

router.get('/linkedin/callback', linkedinLimit, async (req, res) => {
  if (!linkedin.enabled()) return res.status(404).json({ error: 'Nicht verfügbar' });
  const sealed = parseCookies(req.headers.cookie)[LINKEDIN_COOKIE()];
  clearCookie(res, LINKEDIN_COOKIE());
  const st = sealed ? linkedin.openState(sealed, req.query.state) : null; // einmalig: das Cookie ist gelöscht
  if (!st) return back(res, '/anmelden', 'abgelaufen');
  const home = st.mode === 'link' ? '/konto' : '/anmelden';
  if (typeof req.query.code !== 'string' || req.query.error) return back(res, home, 'abgebrochen');
  let sub;
  try {
    sub = await linkedin.fetchSubject(req.query.code);
  } catch {
    logSecurity('linkedin_fail', { ip: req.ip, detail: 'Austausch fehlgeschlagen' });
    return back(res, home, 'fehler');
  }
  if (st.mode === 'link') {
    const user = sessionUser(req);
    if (!user || user.userId !== st.userId) return back(res, '/anmelden', 'anmelden');
    if (!linkedin.link(user.userId, sub)) return back(res, '/konto', 'belegt');
    logSecurity('linkedin_linked', { ip: req.ip, userId: user.userId });
    return back(res, '/konto', 'verknuepft');
  }
  const userId = linkedin.findUserId(sub);
  const account = userId === null ? null : users.getById(userId);
  if (!account || account.status !== 'active') {
    logSecurity('linkedin_unknown', { ip: req.ip });
    return back(res, '/anmelden', 'unbekannt');
  }
  const oldSession = parseCookies(req.headers.cookie)[SESSION_COOKIE()];
  if (oldSession) sessions.destroy(oldSession);
  const session = sessions.create(account.id, { persistent: true, userAgent: req.get('user-agent') || '', ip: req.ip });
  setCookie(res, SESSION_COOKIE(), session.token, { maxAgeSeconds: session.maxAgeSeconds });
  logSecurity('login_ok', { ip: req.ip, userId: account.id, detail: 'LinkedIn' });
  res.redirect(302, '/');
});

router.delete('/linkedin', requireUser, (req, res) => res.json({ unlinked: linkedin.unlink(req.auth.userId) }));

router.post('/logout', (req, res) => {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE()];
  if (token) sessions.destroy(token);
  clearCookie(res, SESSION_COOKIE());
  res.status(204).end();
});

router.post('/logout-all', requireUser, (req, res) => {
  sessions.destroyAll(req.auth.userId);
  clearCookie(res, SESSION_COOKIE());
  logSecurity('logout_all', { ip: req.ip, userId: req.auth.userId });
  res.status(204).end();
});

const profile = (auth) => ({
  email: decryptField(auth.emailEnc, 'email'),
  origin: auth.originLabel,
  createdAt: auth.createdAt,
  lastLoginAt: auth.lastLoginAt,
});

router.get('/me', requireUser, (req, res) => res.json({ ...profile(req.auth), linkedin: { available: linkedin.enabled(), linked: linkedin.isLinked(req.auth.userId) }, network: { incoming: require('../social/connections').countIncoming(req.auth.userId) } }));

router.get('/me/export', requireUser, (req, res) => {
  const data = {};
  for (const row of userData.listForUser(req.auth.userId)) data[row.kind] = { updatedAt: row.updatedAt, data: row.data, ...(row.error && { error: row.error }) };
  const user = users.getById(req.auth.userId);
  res.set('Content-Disposition', 'attachment; filename="student-hub-konto.json"');
  res.json({
    ...profile(req.auth),
    status: user.status,
    consentAt: user.consent_at,
    ageConfirmedAt: user.age_confirmed_at,
    sessions: sessions.listForUser(req.auth.userId).map((s) => ({ createdAt: s.created_at, lastSeenAt: s.last_seen_at, expiresAt: s.expires_at, device: s.device, ip: s.ip_trunc })),
    data,
    attendances: attendance.list(req.auth.userId),
    visibility: require('../social/visibility').get(req.auth.userId),
    publicProfile: require('../social/publicProfile').getOwn(req.auth.userId),
    blocks: require('../social/moderation').listBlocks(req.auth.userId),
    connections: require('../social/connections').list(req.auth.userId),
    linkedinLinked: linkedin.isLinked(req.auth.userId),
    invites: require('../social/invites').list(req.auth.userId).items.map(({ token: _token, ...rest }) => rest),
    unlocks: db.prepare('SELECT resource_id AS resourceId, cost, created_at AS createdAt FROM unlocks WHERE user_id = ?').all(req.auth.userId),
    projects: require('../projects/service').list(req.auth.userId, { scope: 'meine' }).items,
    recommendations: require('../projects/recommendations').list(req.auth.userId),
    confirmationsGiven: db.prepare('SELECT event_id AS eventId, created_at AS createdAt FROM attendance_confirmations WHERE confirmer_user_id = ?').all(req.auth.userId),
    xp: db.prepare('SELECT kind, ref, points, created_at AS createdAt FROM xp_ledger WHERE user_id = ? ORDER BY id').all(req.auth.userId),
  });
});

router.delete('/me', requireUser, (req, res) => {
  const userId = req.auth.userId;
  users.deleteUser(userId);
  logSecurity('account_deleted', { ip: req.ip });
  clearCookie(res, SESSION_COOKIE());
  res.status(204).end();
});

module.exports = router;
module.exports._counters = { accessFailuresIp, accessFailuresGlobal, verifyFailures, registerLimit, loginRequestLimit };
