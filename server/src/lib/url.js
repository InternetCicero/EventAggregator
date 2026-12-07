// Gemeinsame URL-Prüfung (Spec 2026-12-07-security-haertung, F5): nur http(s), ohne Zugangsdaten,
// höchstens 2000 Zeichen. Alles andere (javascript:, data:, file:, ...) wird abgelehnt.
const MAX_URL_LENGTH = 2000;

// Gültige http(s)-Adresse als normalisierter Text, sonst null
function normalizeHttpUrl(value, base) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  if (!text || text.length > MAX_URL_LENGTH) return null;
  let parsed;
  try {
    parsed = base ? new URL(text, base) : new URL(text);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  const out = parsed.toString();
  return out.length > MAX_URL_LENGTH ? null : out;
}

module.exports = { normalizeHttpUrl, MAX_URL_LENGTH };
