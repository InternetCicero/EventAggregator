// Netzwerk-Einstellungen je Mitglied (Spec 2026-12-15-netzwerk-zielbild, Stufe J2): Rangliste nur für Kontakte, LinkedIn-Link.
const db = require('../db/index');

// Nur Profil-Adressen auf linkedin.com, ohne Parameter, Fragment oder Zugangsdaten; gespeichert wird die Normalform
const LINKEDIN_RE = /^https:\/\/(?:www\.|[a-z]{2}\.)?linkedin\.com\/in\/([A-Za-z0-9À-ɏ%_-]{3,100})\/?$/;

function normalizeLinkedin(input) {
  if (typeof input !== 'string') return null;
  const m = LINKEDIN_RE.exec(input.trim());
  return m ? `https://www.linkedin.com/in/${m[1]}` : null;
}

const get = (userId) => db.prepare('SELECT * FROM member_network WHERE user_id = ?').get(userId) ?? { leaderboard_contacts: 0, linkedin_url: null, linkedin_visible: 0 };

function upsert(userId, fields, now = Date.now()) {
  const cur = get(userId);
  const next = { ...cur, ...fields };
  db.prepare(
    `INSERT INTO member_network (user_id, leaderboard_contacts, linkedin_url, linkedin_visible, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET leaderboard_contacts = excluded.leaderboard_contacts, linkedin_url = excluded.linkedin_url,
       linkedin_visible = excluded.linkedin_visible, updated_at = excluded.updated_at`,
  ).run(userId, next.leaderboard_contacts ? 1 : 0, next.linkedin_url ?? null, next.linkedin_visible ? 1 : 0, now);
}

// Eigene LinkedIn-Adresse setzen oder (leer) löschen. Unverifiziert: nur ein Hinweis für Verbundene, nie ein Beweis.
function setLinkedin(userId, input) {
  if (input === '' || input === null || input === undefined) {
    upsert(userId, { linkedin_url: null, linkedin_visible: 0 });
    require('./contactMatch').refreshKeys(userId);
    return { linkedinUrl: null };
  }
  const url = normalizeLinkedin(input);
  if (!url) {
    const { SocialError } = require('./attendees'); // erst hier laden: attendees -> publicProfile -> visibility -> network (Zyklus)
    throw new SocialError('Bitte die Adresse deines LinkedIn-Profils angeben, z. B. https://www.linkedin.com/in/dein-name');
  }
  upsert(userId, { linkedin_url: url });
  require('./contactMatch').refreshKeys(userId);
  return { linkedinUrl: url };
}

module.exports = { get, upsert, setLinkedin, normalizeLinkedin };
