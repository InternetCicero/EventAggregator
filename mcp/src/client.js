// Schmaler Client für /api/admin: ausschließlich GET (der Server ist nur lesend erreichbar),
// Basic-Auth aus der Umgebung, Zeitlimit, begrenzte Antwortgröße.
const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 15_000;

function isLocal(url) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

function createClient({ baseUrl, user, password, fetchImpl = fetch }) {
  if (!baseUrl) throw new Error('STUDENT_HUB_URL fehlt');
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' && !isLocal(base)) throw new Error('STUDENT_HUB_URL muss https sein (nur localhost darf http)');
  if (!user || !password) throw new Error('ADMIN_USER und ADMIN_PASSWORD fehlen');
  const auth = 'Basic ' + Buffer.from(`${user}:${password}`).toString('base64');

  async function get(path, query = {}) {
    if (!/^\/api\/(admin\/[a-z0-9/-]*|health)$/i.test(path) || path.includes('//')) throw new Error('Pfad nicht erlaubt');
    const url = new URL(path, base);
    // Nach der Normalisierung muss der Pfad unverändert sein (kein Ausbruch aus /api/admin)
    if (url.pathname !== path) throw new Error('Pfad nicht erlaubt');
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Authorization: auth, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('Antwort zu groß');
    if (res.status === 404 && path.startsWith('/api/admin/access/')) throw new Error('Konten sind auf diesem Server nicht eingeschaltet (AUTH_ENABLED)');
    if (!res.ok) throw new Error(`Server antwortet mit ${res.status}${res.status === 401 ? ' (Zugangsdaten prüfen)' : ''}`);
    try {
      return JSON.parse(text);
    } catch {
      throw new Error('Antwort ist kein JSON');
    }
  }
  return { get };
}

module.exports = { createClient };
