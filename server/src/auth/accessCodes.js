// Zugangscodes (Spec 2026-12-08-konten, B1, B2): 12 Zeichen aus 32 = 60 Bit, nur als Hash gespeichert,
// Klartext nur direkt nach dem Erstellen. Prüfung und Verbrauch sind getrennt: verbraucht wird bei der Aktivierung.
const crypto = require('node:crypto');
const db = require('../db/index');
const { hashToken, encryptField, decryptField } = require('./crypto');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // genau 32 Zeichen, ohne I und O
const CODE_LENGTH = 12;

function generateCode() {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let out = '';
  for (const b of bytes) out += ALPHABET[b & 31]; // 256 / 32: kein Modulo-Fehler
  return out;
}
const format = (code) => code.match(/.{4}/g).join('-');

// Eingabe tolerant (Groß-/Kleinschreibung, Bindestriche, Leerzeichen); null, wenn die Form nicht passt
function normalizeCode(input) {
  if (typeof input !== 'string' || input.length > 40) return null;
  const c = input.replace(/[\s-]/g, '').toUpperCase();
  if (c.length !== CODE_LENGTH || [...c].some((ch) => !ALPHABET.includes(ch))) return null;
  return c;
}
const hashCode = (canonical) => hashToken('access', canonical);

function createCode({ label, maxUses = null, expiresAt = null, now = Date.now(), owner = null }) {
  const clean = typeof label === 'string' ? label.trim() : '';
  if (!clean || clean.length > 60) throw new Error('Name des Codes: 1 bis 60 Zeichen');
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100_000)) throw new Error('Nutzungsgrenze: ganze Zahl ab 1');
  if (expiresAt !== null && (!Number.isInteger(expiresAt) || expiresAt <= now)) throw new Error('Ablaufdatum muss in der Zukunft liegen');
  const code = generateCode();
  // owner: { userId, groupCodeId, groupLabel } bei Einladungen von Mitgliedern (Stufe J8)
  const info = db
    .prepare('INSERT INTO access_codes (label, code_hash, max_uses, expires_at, created_at, owner_user_id, group_code_id, group_label, code_enc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(clean, hashCode(code), maxUses, expiresAt, now, owner ? owner.userId : null, owner?.groupCodeId ?? null, owner?.groupLabel ?? null, owner ? encryptField(format(code), `member-code:${owner.userId}`) : null);
  return { id: Number(info.lastInsertRowid), label: clean, code: format(code) };
}

// Einheitliches Ergebnis: Grund wird nie an Besucher weitergegeben, nur geprüft
function findUsable(input, now = Date.now()) {
  const canonical = normalizeCode(input);
  if (!canonical) return null;
  const row = db.prepare('SELECT * FROM access_codes WHERE code_hash = ?').get(hashCode(canonical));
  if (!row || row.revoked_at) return null;
  if (row.expires_at !== null && row.expires_at <= now) return null;
  if (row.max_uses !== null && row.uses >= row.max_uses) return null;
  return row;
}

// Verbraucht einen Platz atomar; false, wenn der Code inzwischen widerrufen, abgelaufen oder ausgeschöpft ist
function consume(id, now = Date.now()) {
  const r = db
    .prepare(
      `UPDATE access_codes SET uses = uses + 1
       WHERE id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) AND (max_uses IS NULL OR uses < max_uses)`,
    )
    .run(id, now);
  return r.changes === 1;
}

function revoke(id, now = Date.now()) {
  return db.prepare('UPDATE access_codes SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(now, id).changes === 1;
}

const decryptOwned = (row) => (row.code_enc ? decryptField(row.code_enc, `member-code:${row.owner_user_id}`) : null);

// Die Liste des Admins zeigt nur seine eigenen Codes; Einladungen von Mitgliedern stehen bei den Konten
function list() {
  return db
    .prepare('SELECT id, label, max_uses, uses, expires_at, revoked_at, created_at FROM access_codes WHERE owner_user_id IS NULL ORDER BY id DESC')
    .all();
}

module.exports = { createCode, findUsable, consume, revoke, list, normalizeCode, decryptOwned, ALPHABET };
