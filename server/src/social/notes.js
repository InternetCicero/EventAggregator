// Private Notiz je Kontakt (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 5): nur für den Schreibenden, verschlüsselt.
const db = require('../db/index');
const { encryptField, decryptField } = require('../auth/crypto');
const { hasContactData, cleanText } = require('../lib/contactFilter');
const { SocialError } = require('./attendees');

const MAX = 200;
const ctx = (userId, otherId) => `connection-note:${userId}:${otherId}`;

// Prüft und bereinigt eine Notiz; Kontaktdaten und Links sind nicht erlaubt (wie im Profil)
function clean(input, max = MAX) {
  const text = cleanText(input, max);
  if (hasContactData(text)) throw new SocialError('Notiz: Keine Links, E-Mail-Adressen oder Telefonnummern.');
  return text;
}

function get(userId, otherId) {
  const row = db.prepare('SELECT note_enc FROM connection_notes WHERE user_id = ? AND other_user_id = ?').get(userId, otherId);
  return row ? decryptField(row.note_enc, ctx(userId, otherId)) : '';
}

function set(userId, otherId, input, source = 'manual', now = Date.now()) {
  const text = clean(input);
  if (!text) {
    db.prepare('DELETE FROM connection_notes WHERE user_id = ? AND other_user_id = ?').run(userId, otherId);
    return '';
  }
  db.prepare(
    `INSERT INTO connection_notes (user_id, other_user_id, note_enc, source, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, other_user_id) DO UPDATE SET note_enc = excluded.note_enc, source = excluded.source, updated_at = excluded.updated_at`,
  ).run(userId, otherId, encryptField(text, ctx(userId, otherId)), source, now);
  return text;
}

// Vorbelegung aus einem Code: überschreibt keine Notiz, die jemand schon selbst geschrieben hat
function setDefault(userId, otherId, text, now = Date.now()) {
  if (!text || db.prepare('SELECT 1 FROM connection_notes WHERE user_id = ? AND other_user_id = ?').get(userId, otherId)) return;
  set(userId, otherId, text, 'invite', now);
}

module.exports = { get, set, setDefault, clean, MAX };
