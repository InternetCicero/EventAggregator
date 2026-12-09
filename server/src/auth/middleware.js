// Gemeinsame Prüfungen für Konten-Routen (Spec 2026-12-08-konten, B8, B9).
const sessions = require('./sessions');
const { SESSION_COOKIE, parseCookies } = require('./cookies');

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const deny = (res, status, message) => res.status(status).json({ error: message });

function expectedOrigin(req) {
  return process.env.PUBLIC_ORIGIN || `${req.protocol}://${req.get('host')}`;
}

// CSRF-Schutz: ändernde Anfragen müssen vom eigenen Ursprung kommen und (bei Inhalt) als JSON gesendet werden.
// Zusätzlich zu SameSite=Lax am Cookie. Fehlen Origin und Sec-Fetch-Site ganz, kommt die Anfrage nicht aus einem Browser.
function requireSameSite(req, res, next) {
  if (SAFE.has(req.method)) return next();
  const site = req.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return deny(res, 403, 'Anfrage nicht erlaubt');
  const origin = req.get('origin');
  if (origin !== undefined && origin !== expectedOrigin(req)) return deny(res, 403, 'Anfrage nicht erlaubt');
  if (req.method !== 'DELETE' && req.path !== '/logout' && !/^application\/json\b/i.test(req.get('content-type') || '')) return deny(res, 403, 'Anfrage nicht erlaubt');
  next();
}

// Nutzer-Nr. kommt ausschließlich aus der Sitzung, nie aus der Anfrage (B9)
function requireUser(req, res, next) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE()];
  const found = sessions.find(token);
  if (!found) return deny(res, 401, 'Nicht angemeldet');
  req.auth = { userId: found.userId, sessionToken: token, originLabel: found.originLabel, createdAt: found.createdAt, lastLoginAt: found.lastLoginAt, emailEnc: found.emailEnc };
  next();
}

module.exports = { requireSameSite, requireUser };
