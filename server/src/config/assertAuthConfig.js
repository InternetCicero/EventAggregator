// Beim Start prüfen, dass Konten vollständig konfiguriert sind (Spec 2026-12-08-konten, AC-10).
// Ohne AUTH_ENABLED=true gibt es keine Konten und keine Anforderungen.
const authEnabled = (env = process.env) => env.AUTH_ENABLED === 'true';

function assertAuthConfig(env = process.env) {
  if (!authEnabled(env)) return [];
  const problems = [];
  if (!env.AUTH_PEPPER || env.AUTH_PEPPER.length < 32) problems.push('AUTH_PEPPER fehlt oder ist kürzer als 32 Zeichen');
  const key = Buffer.from(env.DATA_KEY || '', 'base64');
  if (key.length !== 32 || key.toString('base64') !== (env.DATA_KEY || '').trim()) problems.push('DATA_KEY fehlt oder ist kein Base64-Wert mit genau 32 Byte');
  for (const name of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM']) if (!env[name]) problems.push(`${name} ist nicht gesetzt`);
  const port = Number(env.SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('SMTP_PORT fehlt oder ist keine gültige Portnummer');
  if (port === 25) problems.push('SMTP_PORT 25 ist bei Google Cloud gesperrt: bitte 465 oder 587 verwenden');
  // Anmeldung nur über HTTPS: E-Mail, Zugangscode und Einmalcode dürfen nie im Klartext übertragen werden.
  // Nur für lokale Entwicklung ist http://localhost erlaubt (zusammen mit AUTH_COOKIE_SECURE=off).
  const origin = env.PUBLIC_ORIGIN || '';
  const dev = env.AUTH_COOKIE_SECURE === 'off' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (!dev && !/^https:\/\/[^/\s]+$/.test(origin)) problems.push('PUBLIC_ORIGIN fehlt oder ist nicht von der Form https://host (ohne Pfad); Konten laufen nur über HTTPS');
  if (env.AUTH_COOKIE_SECURE === 'off' && !dev) problems.push('AUTH_COOKIE_SECURE=off ist nur für http://localhost erlaubt');
  if (problems.length) throw new Error(`Konten sind eingeschaltet, aber die Konfiguration ist unvollständig: ${problems.join('; ')}.`);
  const warnings = [];
  if (env.AUTH_COOKIE_SECURE === 'off') warnings.push('AUTH_COOKIE_SECURE=off: Sitzungs-Cookies ohne Secure-Flag (nur für lokale Entwicklung!)');
  return warnings;
}

module.exports = { assertAuthConfig, authEnabled };
