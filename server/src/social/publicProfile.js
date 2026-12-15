// Öffentliches Profil (Spec 2026-12-14-sichtbarkeit): eine eigene, schlanke Datenform, vom Mitglied ausdrücklich gesetzt.
// Das verschlüsselte Profil wird nie ausgelesen.
const crypto = require('node:crypto');
const db = require('../db/index');
const { hasContactData, cleanText } = require('../lib/contactFilter');
const ledger = require('../xp/ledger');
const visibility = require('./visibility');

const GOAL_KINDS = ['Praktikum finden', 'Berufseinstieg', 'Werkstudentenstelle', 'Netzwerk aufbauen', 'Fähigkeit lernen', 'Gründen', 'Sonstiges'];
const STYLE_TYPES = ['dealmaker', 'netzwerker', 'case-junkie', 'strategie-nerd', 'pitch-pirat', 'kaffee-connector', 'techie', 'tueftler'];
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,29}$/u;
const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

class ProfileError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const newPublicId = () => Array.from(crypto.randomBytes(12), (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
const nameKey = (name) => name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\s._-]+/g, '');

function clean(input) {
  const displayName = cleanText(input?.displayName, 100); // zu lange Namen werden abgelehnt, nicht gekürzt
  if (!NAME_RE.test(displayName) || nameKey(displayName).length < 2) throw new ProfileError('Der Anzeigename braucht 2 bis 30 Zeichen (Buchstaben, Ziffern, Leerzeichen, . _ -).');
  const bio = cleanText(input?.bio, 160);
  const studySubject = cleanText(input?.studySubject, 60);
  const city = cleanText(input?.city, 40);
  for (const [label, text] of [['Anzeigename', displayName], ['Kurztext', bio], ['Studienfach', studySubject], ['Stadt', city]]) {
    if (hasContactData(text)) throw new ProfileError(`${label}: Keine Links, E-Mail-Adressen oder Telefonnummern.`);
  }
  const styleType = input?.styleType === null || input?.styleType === undefined || input?.styleType === '' ? null : input.styleType;
  if (styleType !== null && !STYLE_TYPES.includes(styleType)) throw new ProfileError('Unbekannter Arbeitstyp.');
  const kinds = Array.isArray(input?.goalKinds) ? input.goalKinds : [];
  if (kinds.some((k) => !GOAL_KINDS.includes(k))) throw new ProfileError('Unbekannte Zielart.');
  return { displayName, bio, studySubject, city, styleType, goalKinds: [...new Set(kinds)].slice(0, 3) };
}

function upsert(userId, input, now = Date.now()) {
  const c = clean(input);
  const key = nameKey(c.displayName);
  return db.transaction(() => {
    const taken = db.prepare('SELECT user_id FROM public_profiles WHERE display_name_key = ? AND user_id <> ?').get(key, userId);
    if (taken) throw new ProfileError('Dieser Anzeigename ist schon vergeben.', 409);
    const existing = db.prepare('SELECT public_id FROM public_profiles WHERE user_id = ?').get(userId);
    if (existing) {
      db.prepare('UPDATE public_profiles SET display_name = ?, display_name_key = ?, bio = ?, style_type = ?, study_subject = ?, city = ?, goal_kinds = ?, updated_at = ? WHERE user_id = ?').run(
        c.displayName, key, c.bio, c.styleType, c.studySubject, c.city, JSON.stringify(c.goalKinds), now, userId,
      );
    } else {
      db.prepare('INSERT INTO public_profiles (user_id, public_id, display_name, display_name_key, bio, style_type, study_subject, city, goal_kinds, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        userId, newPublicId(), c.displayName, key, c.bio, c.styleType, c.studySubject, c.city, JSON.stringify(c.goalKinds), now,
      );
    }
    return getOwn(userId);
  })();
}

const shape = (r) => ({
  publicId: r.public_id,
  displayName: r.display_name,
  bio: r.bio,
  styleType: r.style_type,
  studySubject: r.study_subject,
  city: r.city,
  goalKinds: JSON.parse(r.goal_kinds || '[]'),
});

function getOwn(userId) {
  const r = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(userId);
  return r ? { ...shape(r), hiddenByAdmin: Boolean(r.hidden_by_admin) } : null;
}

// Löscht das öffentliche Profil und macht alles wieder privat
function remove(userId) {
  db.transaction(() => {
    // Vom Betreiber ausgeblendete Profile bleiben (ausgeblendet) bestehen, sonst ließe sich die Sperre durch Löschen und Neuanlegen umgehen
    db.prepare('DELETE FROM public_profiles WHERE user_id = ? AND hidden_by_admin = 0').run(userId);
    db.prepare('UPDATE member_visibility SET show_profile = 0, show_attendance = 0, show_leaderboard = 0 WHERE user_id = ?').run(userId);
  })();
}

const isBlocked = (a, b) => Boolean(db.prepare('SELECT 1 FROM blocks WHERE (user_id = ? AND blocked_user_id = ?) OR (user_id = ? AND blocked_user_id = ?)').get(a, b, b, a));

// Profil eines anderen Mitglieds: nur sichtbar, wenn veröffentlicht, nicht ausgeblendet, nicht gesperrt (in beide Richtungen)
function viewByPublicId(viewerId, publicId) {
  if (typeof publicId !== 'string' || !/^[a-z0-9]{12}$/.test(publicId)) return null;
  const p = db.prepare(`SELECT p.* FROM public_profiles p WHERE p.public_id = ? AND ${visibility.visibleProfileSql}`).get(publicId);
  if (!p) return null;
  if (p.user_id !== viewerId && isBlocked(viewerId, p.user_id)) return null;
  const vis = visibility.get(p.user_id);
  const level = ledger.summary(p.user_id).level;
  const attended = vis.showAttendance ? db.prepare("SELECT COUNT(*) AS n FROM attendances WHERE user_id = ? AND status = 'attended'").get(p.user_id).n : null;
  const connection = p.user_id === viewerId ? null : require('./connections').stateWith(viewerId, p.user_id);
  const doneProjects = require('../projects/service').doneProjects(p.user_id).map(({ id, title, category }) => ({ id, title, category }));
  const recommendations = require('../projects/recommendations').approvedFor(p.user_id);
  // LinkedIn-Link nur für Verbundene und nur, wenn das Mitglied ihn freigegeben hat (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 5)
  const net = require('./network').get(p.user_id);
  const linkedinUrl = connection === 'connected' && net.linkedin_visible && net.linkedin_url ? net.linkedin_url : null;
  return { ...shape(p), level, attended, self: p.user_id === viewerId, connection, linkedinUrl, projects: doneProjects, recommendations };
}

const userIdOfPublicId = (publicId) => (typeof publicId === 'string' && /^[a-z0-9]{12}$/.test(publicId) ? db.prepare('SELECT user_id FROM public_profiles WHERE public_id = ?').get(publicId)?.user_id ?? null : null);

module.exports = { upsert, getOwn, remove, viewByPublicId, userIdOfPublicId, isBlocked, ProfileError, GOAL_KINDS, STYLE_TYPES };
