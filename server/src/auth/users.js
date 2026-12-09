// Nutzerzeilen (Spec 2026-12-08-konten). Die E-Mail liegt verschlüsselt in der Datei, gesucht wird über den HMAC.
const db = require('../db/index');
const { encryptField, decryptField, emailLookup } = require('./crypto');

const findByEmail = (email) => db.prepare('SELECT * FROM users WHERE email_hmac = ?').get(emailLookup(email));
const getById = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const emailOf = (row) => decryptField(row.email_enc, 'email');
const encryptEmail = (email) => encryptField(email, 'email');

function createPending({ email, code, consentAt, now = Date.now() }) {
  const info = db
    .prepare(
      `INSERT INTO users (email_enc, email_hmac, status, origin_code_id, origin_label, consent_at, age_confirmed_at, created_at)
       VALUES (?, ?, 'pending', ?, ?, ?, ?, ?)`,
    )
    .run(encryptEmail(email), emailLookup(email), code.id, code.label, consentAt, consentAt, now);
  return Number(info.lastInsertRowid);
}

// Ein noch unbestätigtes Konto bekommt bei erneuter Registrierung die aktuelle Herkunft
function refreshPending(id, { code, consentAt }) {
  db.prepare("UPDATE users SET origin_code_id = ?, origin_label = ?, consent_at = ?, age_confirmed_at = ? WHERE id = ? AND status = 'pending'").run(
    code.id,
    code.label,
    consentAt,
    consentAt,
    id,
  );
}

const setStatus = (id, status) => db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, id).changes === 1;

// Löscht Konto, Sitzungen und Daten (Fremdschlüssel), dazu offene Anfragen zur Adresse; Protokollzeilen verlieren die Nummer
function deleteUser(id) {
  const user = getById(id);
  if (!user) return false;
  db.transaction(() => {
    db.prepare('DELETE FROM login_challenges WHERE email_hmac = ? OR user_id = ?').run(user.email_hmac, id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
  })();
  return true;
}

// Für den Admin: nur maskiert, kein Massenexport von Adressen (B24)
function maskEmail(email) {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}
function listMasked() {
  return db
    .prepare('SELECT id, email_enc, status, origin_label, created_at, activated_at, last_login_at FROM users ORDER BY id DESC LIMIT 500')
    .all()
    .map(({ email_enc, ...rest }) => ({ ...rest, email: maskEmail(decryptField(email_enc, 'email')) }));
}

module.exports = { findByEmail, getById, emailOf, encryptEmail, createPending, refreshPending, setStatus, deleteUser, listMasked, maskEmail };
