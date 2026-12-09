// Basic-Auth für /api/admin (Spec 2026-12-07-security-haertung, F4):
// zeitkonstanter Vergleich, Sperre nach zu vielen Fehlversuchen je IP, keine Standard-Zugangsdaten.
const crypto = require('node:crypto');
const { createFailureCounter, ipKey } = require('./rateLimit');

const failures = createFailureCounter({ windowMs: 15 * 60_000, max: 10 });

// Beide Seiten vorher hashen, damit timingSafeEqual gleich lange Eingaben bekommt und die Länge nichts verrät
const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

function adminAuth(req, res, next) {
  const expectedUser = process.env.ADMIN_USER;
  const expectedPass = process.env.ADMIN_PASSWORD;
  // Ohne Konfiguration nie freigeben (der Server startet in diesem Fall gar nicht, siehe assertAdminConfig)
  if (!expectedUser || !expectedPass) return res.status(503).send('Admin nicht konfiguriert');

  const key = ipKey(req.ip);
  if (failures.isBlocked(key)) {
    res.set('Retry-After', String(failures.retryAfter(key)));
    return res.status(429).send('Zu viele Fehlversuche. Bitte später erneut versuchen.');
  }

  const header = req.headers.authorization || '';
  const [scheme, encoded] = header.split(' ');

  let name = '';
  let pass = '';
  if (scheme === 'Basic' && encoded) {
    const decoded = Buffer.from(encoded, 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    if (idx >= 0) {
      name = decoded.slice(0, idx);
      pass = decoded.slice(idx + 1);
    }
  }

  // Beide Vergleiche immer ausführen (kein vorzeitiger Abbruch)
  const userOk = same(name, expectedUser);
  const passOk = same(pass, expectedPass);
  if (!(userOk && passOk)) {
    if (header) failures.recordFailure(key); // fehlender Header (Seitenaufruf ohne Anmeldung) zählt nicht
    res.set('WWW-Authenticate', 'Basic realm="Admin"');
    return res.status(401).send('Zugriff verweigert');
  }
  next();
}

adminAuth.resetFailures = () => failures.reset();
module.exports = adminAuth;
