// Einladungslinks/QR zum Vernetzen (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 7a). Nur zwischen Mitgliedern:
// Auf die Plattform kommt man weiter nur mit Zugangscode (Abschnitt 7b).
const db = require('../db/index');
const { randomToken, hashToken, encryptField, decryptField } = require('../auth/crypto');
const connections = require('./connections');
const notes = require('./notes');
const profiles = require('./publicProfile');
const visibility = require('./visibility');
const { SocialError } = require('./attendees');

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MODES = {
  personal: { ttl: 14 * DAY, maxUses: 1 },
  event: { ttl: 24 * HOUR, maxUses: 200 },
  // Fester Code (Visitenkarte, Folie, Profilbild): kein Ablauf, beliebig oft nutzbar, jederzeit beendbar. Nur einer je Mitglied.
  profile: { ttl: 3650 * DAY, maxUses: 1_000_000, permanent: true },
};
const MAX_ACTIVE = 3;
const MAX_REDEEMS_PER_DAY = 30;
const NOTE_MAX = 60;
const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;
const ctx = (inviterId) => `invite-token:${inviterId}`;
const invalid = () => new SocialError('Dieser Code ist nicht gültig.', 404);

const usesOf = (id) => db.prepare('SELECT COUNT(*) AS n FROM invite_uses WHERE invite_id = ?').get(id).n;
const isActive = (row, now) => !row.ended_at && row.expires_at > now && usesOf(row.id) < row.max_uses;

function shape(row, now) {
  return {
    id: row.id,
    token: decryptField(row.token_enc, ctx(row.inviter_id)),
    mode: row.permanent ? 'profile' : row.mode,
    note: row.note,
    expiresAt: row.permanent ? null : row.expires_at,
    maxUses: row.max_uses,
    uses: usesOf(row.id),
    active: isActive(row, now),
  };
}

function create(userId, input = {}, now = Date.now()) {
  const mode = Object.hasOwn(MODES, input.mode) ? input.mode : null;
  if (!mode) throw new SocialError('Ungültige Auswahl.');
  if (!visibility.get(userId).showProfile) throw new SocialError('Veröffentliche zuerst dein Profil (Ich → Sichtbarkeit), damit sich andere mit dir vernetzen können.', 403);
  const active = db.prepare('SELECT * FROM invites WHERE inviter_id = ? AND ended_at IS NULL AND expires_at > ?').all(userId, now).filter((r) => isActive(r, now));
  if (active.length >= MAX_ACTIVE) throw new SocialError(`Höchstens ${MAX_ACTIVE} aktive Codes. Beende einen, um einen neuen zu erzeugen.`, 429);
  const cfg = MODES[mode];
  if (cfg.permanent && active.some((r) => r.permanent)) throw new SocialError('Du hast schon einen festen Code. Beende ihn, um einen neuen zu erzeugen.', 409);
  const note = notes.clean(input.note ?? '', NOTE_MAX);
  const token = randomToken(16); // 128 Bit, 22 Zeichen
  const id = db
    .prepare('INSERT INTO invites (inviter_id, token_hash, token_enc, mode, note, max_uses, created_at, expires_at, permanent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(userId, hashToken('invite', token), encryptField(token, ctx(userId)), cfg.permanent ? 'event' : mode, note, cfg.maxUses, now, now + cfg.ttl, cfg.permanent ? 1 : 0).lastInsertRowid;
  return shape(db.prepare('SELECT * FROM invites WHERE id = ?').get(id), now);
}

// Aktive Codes und die der letzten 7 Tage (mit Zähler)
function list(userId, now = Date.now()) {
  const rows = db.prepare('SELECT * FROM invites WHERE inviter_id = ? AND (created_at >= ? OR (permanent = 1 AND ended_at IS NULL)) ORDER BY id DESC LIMIT 20').all(userId, now - 7 * DAY);
  return { items: rows.map((r) => shape(r, now)), maxActive: MAX_ACTIVE };
}

function end(userId, id, now = Date.now()) {
  const r = db.prepare('UPDATE invites SET ended_at = ? WHERE id = ? AND inviter_id = ? AND ended_at IS NULL').run(now, id, userId);
  if (!r.changes) throw invalid();
  return { ended: true };
}

function find(token, now) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) throw invalid();
  const row = db.prepare('SELECT * FROM invites WHERE token_hash = ?').get(hashToken('invite', token));
  if (!row || !isActive(row, now)) throw invalid();
  return row;
}

const publicOf = (userId) => db.prepare('SELECT public_id, display_name FROM public_profiles WHERE user_id = ?').get(userId);

// Vorschau für angemeldete Mitglieder: nur Name der einladenden Person und die Herkunftsnotiz; einheitliche 404 sonst
function preview(viewerId, token, now = Date.now()) {
  const row = find(token, now);
  const p = publicOf(row.inviter_id);
  if (!p || row.inviter_id === viewerId || !profiles.viewByPublicId(viewerId, p.public_id)) throw invalid();
  return { inviter: { publicId: p.public_id, displayName: p.display_name }, note: row.note, mode: row.permanent ? 'profile' : row.mode, expiresAt: row.permanent ? null : row.expires_at, connection: connections.stateWith(viewerId, row.inviter_id) };
}

// Einlösen: Die einladende Seite hat beim Erzeugen vorab zugestimmt, die scannende Seite bestätigt mit diesem Aufruf.
// Beide Seiten bekommen die Notiz des Codes als private Notiz; die scannende Seite darf sie vorher ändern.
function redeem(viewerId, token, input = {}, now = Date.now()) {
  const row = find(token, now);
  if (row.inviter_id === viewerId) throw new SocialError('Das ist dein eigener Code.', 400);
  if (!visibility.get(viewerId).showProfile) throw new SocialError('Veröffentliche zuerst dein Profil (Ich → Sichtbarkeit), um dich zu vernetzen.', 403);
  const p = publicOf(row.inviter_id);
  if (!p || !profiles.viewByPublicId(viewerId, p.public_id)) throw invalid();
  const ownNote = typeof input.note === 'string' ? notes.clean(input.note, NOTE_MAX) : null;
  return db.transaction(() => {
    if (db.prepare('SELECT COUNT(*) AS n FROM invite_uses WHERE user_id = ? AND created_at >= ?').get(viewerId, now - DAY).n >= MAX_REDEEMS_PER_DAY)
      throw new SocialError('Zu viele Einlösungen heute. Versuche es morgen wieder.', 429);
    const got = connections.connectDirect(row.inviter_id, viewerId, now); // wirft 409, wenn schon vernetzt; verbraucht dann keine Nutzung
    db.prepare('INSERT INTO invite_uses (invite_id, user_id, created_at) VALUES (?, ?, ?)').run(row.id, viewerId, now);
    notes.setDefault(row.inviter_id, viewerId, row.note, now);
    if (ownNote === null) notes.setDefault(viewerId, row.inviter_id, row.note, now);
    else if (ownNote) notes.set(viewerId, row.inviter_id, ownNote, 'invite', now);
    return { status: 'connected', awarded: got, inviter: { publicId: p.public_id, displayName: p.display_name } };
  })();
}

module.exports = { create, list, end, preview, redeem, MODES, MAX_ACTIVE, NOTE_MAX };
