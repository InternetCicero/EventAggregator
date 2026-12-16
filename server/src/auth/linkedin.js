// „Mit LinkedIn anmelden“ (OpenID Connect), Spec 2026-12-15-netzwerk-zielbild, Stufe J4.
// Nur für bestehende Konten: Die Verknüpfung wird in einem angemeldeten Konto angelegt, danach genügt ein Tipp zum Anmelden.
// Neue Konten entstehen weiter nur mit E-Mail und Zugangscode; es wird nie anhand einer E-Mail-Adresse zusammengeführt.
// Gespeichert wird nur ein Suchwert der LinkedIn-Kennung (sub), kein Name, kein Foto, kein Token.
const db = require('../db/index');
const { hashToken, randomToken, encryptField, decryptField, safeEqualHex } = require('./crypto');

const AUTH_URL = 'https://www.linkedin.com/oauth/v2/authorization';
const TOKEN_URL = 'https://www.linkedin.com/oauth/v2/accessToken';
const USERINFO_URL = 'https://api.linkedin.com/v2/userinfo';
const STATE_TTL_MS = 10 * 60_000;
const SCOPE = 'openid profile email';
const PROVIDER = 'linkedin';

// Für Tests austauschbar
const deps = { fetch: (...args) => fetch(...args), now: () => Date.now() };

function config(env = process.env) {
  const clientId = env.LINKEDIN_CLIENT_ID;
  const clientSecret = env.LINKEDIN_CLIENT_SECRET;
  if (!clientId || !clientSecret || !env.PUBLIC_ORIGIN) return null;
  return { clientId, clientSecret, redirectUri: env.LINKEDIN_REDIRECT_URI || `${env.PUBLIC_ORIGIN}/api/auth/linkedin/callback` };
}
const enabled = () => config() !== null;

// Zustand der Anmeldung steht verschlüsselt im Cookie (kein Server-Speicher): state, Modus, ggf. Nutzer, Ablauf
function newState({ mode, userId = null }) {
  const state = randomToken(24);
  const sealed = encryptField(JSON.stringify({ state, mode, userId, exp: deps.now() + STATE_TTL_MS }), 'linkedin-state');
  return { state, sealed };
}
function openState(sealed, stateParam) {
  try {
    const data = JSON.parse(decryptField(sealed, 'linkedin-state'));
    if (typeof stateParam !== 'string' || stateParam.length > 100) return null;
    if (!Number.isFinite(data.exp) || data.exp < deps.now()) return null;
    // gleichlanger Vergleich über Hashes
    if (!safeEqualHex(hashToken('linkedin-state', data.state), hashToken('linkedin-state', stateParam))) return null;
    return data;
  } catch {
    return null;
  }
}

function authorizeUrl(state) {
  const c = config();
  const q = new URLSearchParams({ response_type: 'code', client_id: c.clientId, redirect_uri: c.redirectUri, state, scope: SCOPE });
  return `${AUTH_URL}?${q}`;
}

async function request(url, options) {
  const res = await deps.fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`LinkedIn antwortet mit ${res.status}`);
  return res.json();
}

// Code gegen Zugriffstoken tauschen (serverseitig, mit Client-Secret) und die Kennung abfragen
async function fetchSubject(code) {
  const c = config();
  const token = await request(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: c.redirectUri }),
  });
  if (typeof token.access_token !== 'string') throw new Error('Kein Zugriffstoken');
  const info = await request(USERINFO_URL, { headers: { authorization: `Bearer ${token.access_token}` } });
  if (typeof info.sub !== 'string' || info.sub.length < 3 || info.sub.length > 200) throw new Error('Keine Kennung');
  return info.sub;
}

const keyOf = (sub) => hashToken('identity:linkedin', sub);
const findUserId = (sub) => db.prepare('SELECT user_id FROM auth_identities WHERE provider = ? AND subject_key = ?').get(PROVIDER, keyOf(sub))?.user_id ?? null;
const isLinked = (userId) => db.prepare('SELECT 1 FROM auth_identities WHERE user_id = ? AND provider = ?').get(userId, PROVIDER) !== undefined;

// false, wenn die Kennung schon zu einem anderen Konto gehört
function link(userId, sub, now = deps.now()) {
  const other = findUserId(sub);
  if (other !== null && other !== userId) return false;
  db.prepare('INSERT INTO auth_identities (user_id, provider, subject_key, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, provider) DO UPDATE SET subject_key = excluded.subject_key').run(userId, PROVIDER, keyOf(sub), now);
  return true;
}
const unlink = (userId) => db.prepare('DELETE FROM auth_identities WHERE user_id = ? AND provider = ?').run(userId, PROVIDER).changes > 0;

module.exports = { enabled, config, newState, openState, authorizeUrl, fetchSubject, findUserId, isLinked, link, unlink, deps, STATE_TTL_MS };
