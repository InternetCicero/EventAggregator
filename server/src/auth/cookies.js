// Cookies ohne zusätzliche Abhängigkeit. Im Betrieb mit __Host-Präfix (nur Secure, Pfad /, ohne Domain).
// AUTH_COOKIE_SECURE=off erlaubt lokale Entwicklung über http.
const secure = () => process.env.AUTH_COOKIE_SECURE !== 'off';
const name = (base) => (secure() ? `__Host-${base}` : base);
const SESSION_COOKIE = () => name('sid');
const CHALLENGE_COOKIE = () => name('challenge');

function parseCookies(header) {
  const out = {};
  if (typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (!Object.hasOwn(out, key)) out[key] = value; // erster Wert gewinnt
  }
  return out;
}

function setCookie(res, cookieName, value, { maxAgeSeconds, sameSite = 'Lax' } = {}) {
  const parts = [`${cookieName}=${value}`, 'Path=/', 'HttpOnly', `SameSite=${sameSite}`];
  if (secure()) parts.push('Secure');
  if (maxAgeSeconds !== undefined) parts.push(`Max-Age=${maxAgeSeconds}`);
  res.append('Set-Cookie', parts.join('; '));
}
const clearCookie = (res, cookieName, sameSite = 'Lax') => setCookie(res, cookieName, '', { maxAgeSeconds: 0, sameSite });

module.exports = { SESSION_COOKIE, CHALLENGE_COOKIE, parseCookies, setCookie, clearCookie };
