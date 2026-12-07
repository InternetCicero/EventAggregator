// Sicherheits-Header für alle API-Antworten (Spec 2026-12-07-security-haertung, F3).
// Die Header für die Seite selbst (HTML) setzt nginx, siehe deploy/nginx.conf.
function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Cross-Origin-Resource-Policy', 'same-origin');
  res.set('X-Frame-Options', 'DENY');
  // Admin-Antworten (Moderationsdaten, Statistik) nie zwischenspeichern
  if (req.path.startsWith('/api/admin')) res.set('Cache-Control', 'no-store');
  next();
}

module.exports = securityHeaders;
