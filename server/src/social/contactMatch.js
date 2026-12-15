// Abgleich importierter Kontaktlisten (Spec 2026-12-15-netzwerk-zielbild, Stufe J3).
// Der Browser schickt nur SHA-256-Werte von E-Mail-Adressen und LinkedIn-Kennungen. Der Server bildet daraus gesalzene Schlüssel
// und vergleicht sie mit denen von Mitgliedern, die „auffindbar“ eingeschaltet haben (Standard aus). Treffer ohne Mitglied werden
// weder gespeichert noch protokolliert.
const db = require('../db/index');
const ledger = require('../xp/ledger');
const profiles = require('./publicProfile');
const network = require('./network');
const { decryptField, matchKey, normalizeEmail } = require('../auth/crypto');
const { createHash } = require('node:crypto');

const MAX_HASHES = 2000;
const MAX_RESULTS = 100;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const HEX = /^[0-9a-f]{64}$/;

// Gleiche Normalform wie im Browser (client/src/lib/network/importers.js)
const linkedinSlug = (url) => {
  const m = /linkedin\.com\/in\/([^/?#\s]+)/i.exec(String(url ?? ''));
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]).toLowerCase();
  } catch {
    return m[1].toLowerCase();
  }
};

function refreshKeys(userId) {
  const net = network.get(userId);
  if (!net.discoverable) return;
  const user = db.prepare('SELECT email_enc FROM users WHERE id = ?').get(userId);
  const email = user ? normalizeEmail(decryptField(user.email_enc, 'email')) : null;
  const slug = linkedinSlug(net.linkedin_url);
  db.prepare('UPDATE member_network SET match_email_key = ?, match_linkedin_key = ? WHERE user_id = ?').run(
    email ? matchKey(sha256(email)) : null,
    slug ? matchKey(sha256(slug)) : null,
    userId,
  );
}

function setDiscoverable(userId, on, now = Date.now()) {
  if (on) {
    const ok = db.prepare('SELECT 1 FROM public_profiles p JOIN member_visibility v ON v.user_id = p.user_id WHERE p.user_id = ? AND v.show_profile = 1').get(userId);
    if (!ok) {
      const { SocialError } = require('./attendees');
      throw new SocialError('Veröffentliche zuerst dein Profil unter „Sichtbarkeit“.');
    }
    network.upsert(userId, {}, now);
    db.prepare('UPDATE member_network SET discoverable = 1 WHERE user_id = ?').run(userId);
    refreshKeys(userId);
  } else {
    network.upsert(userId, {}, now);
    db.prepare('UPDATE member_network SET discoverable = 0, match_email_key = NULL, match_linkedin_key = NULL WHERE user_id = ?').run(userId);
  }
  return { discoverable: Boolean(on) };
}

// hashes: [{ k: 'e' | 'l', h: 64 Hexzeichen }]
function match(viewerId, hashes) {
  const { SocialError } = require('./attendees');
  if (!Array.isArray(hashes) || hashes.length === 0) throw new SocialError('Keine Kontakte übergeben.');
  if (hashes.length > MAX_HASHES) throw new SocialError(`Höchstens ${MAX_HASHES} Kontakte je Abgleich.`);
  const emailKeys = new Set();
  const linkedinKeys = new Set();
  for (const x of hashes) {
    if (!x || typeof x.h !== 'string' || !HEX.test(x.h) || (x.k !== 'e' && x.k !== 'l')) throw new SocialError('Ungültige Kontaktdaten.');
    (x.k === 'e' ? emailKeys : linkedinKeys).add(matchKey(x.h));
  }
  const find = db.prepare(
    `SELECT n.user_id FROM member_network n JOIN member_visibility v ON v.user_id = n.user_id JOIN public_profiles p ON p.user_id = n.user_id
     WHERE n.discoverable = 1 AND v.show_profile = 1 AND p.hidden_by_admin = 0 AND n.user_id <> ? AND (n.match_email_key = ? OR n.match_linkedin_key = ?)`,
  );
  const found = new Set();
  for (const key of [...emailKeys, ...linkedinKeys]) for (const r of find.all(viewerId, key, key)) found.add(r.user_id);
  const items = [];
  for (const userId of found) {
    const row = db.prepare('SELECT public_id FROM public_profiles WHERE user_id = ?').get(userId);
    const view = row && profiles.viewByPublicId(viewerId, row.public_id);
    if (!view || view.connection === 'connected' || view.connection === 'pending_out' || view.connection === 'pending_in') continue;
    items.push({ publicId: view.publicId, displayName: view.displayName, level: ledger.summary(userId).level });
    if (items.length >= MAX_RESULTS) break;
  }
  return { items };
}

module.exports = { setDiscoverable, refreshKeys, match, linkedinSlug, MAX_HASHES };
