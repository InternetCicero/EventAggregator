// Verschlüsselung und Hashes für Konten (Spec 2026-12-08-konten, B1, B3, B11, B17).
// AUTH_PEPPER (Hashes, Suchwerte) und DATA_KEY (Feldverschlüsselung) kommen nur aus der Umgebung.
const crypto = require('node:crypto');

const derived = new Map();
function pepper() {
  const p = process.env.AUTH_PEPPER;
  if (!p || p.length < 32) throw new Error('AUTH_PEPPER fehlt oder ist kürzer als 32 Zeichen');
  return p;
}
// Je Verwendungszweck ein eigener Schlüssel, damit ein Hash nie an anderer Stelle gültig ist
function keyFor(purpose) {
  const p = pepper();
  const id = `${purpose}\0${p}`;
  if (!derived.has(id)) {
    derived.set(id, Buffer.from(crypto.hkdfSync('sha256', p, 'studenthub-konten-v1', purpose, 32)));
  }
  return derived.get(id);
}
function dataKey() {
  const raw = process.env.DATA_KEY || '';
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32 || key.toString('base64') !== raw.trim()) throw new Error('DATA_KEY fehlt oder ist kein Base64-Wert mit 32 Byte');
  return key;
}

const hmac = (purpose, value) => crypto.createHmac('sha256', keyFor(purpose)).update(String(value)).digest('hex');
// Der Suchwert der E-Mail hängt am DATA_KEY, nicht am Pepper: Ein Wechsel des Peppers (Notfall) macht nur Sitzungen und Codes
// ungültig, die Konten bleiben auffindbar. Wer den DATA_KEY wechselt, muss ohnehin neu verschlüsseln und neu indizieren.
const emailKey = () => Buffer.from(crypto.hkdfSync('sha256', dataKey(), 'studenthub-konten-v1', 'email-lookup', 32));

// Zufällige Kennung (Sitzung, Anfrage), als URL-sicherer Text
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
// Hash einer Kennung; purpose trennt Sitzung, Anfrage, Einmalcode, Zugangscode
const hashToken = (purpose, token) => hmac(`token:${purpose}`, token);
// Suchwert für eine (normalisierte) E-Mail-Adresse
const emailLookup = (email) => crypto.createHmac('sha256', emailKey()).update(String(email)).digest('hex');

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a), 'hex');
  const y = Buffer.from(String(b), 'hex');
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// AES-256-GCM, neue Nonce je Wert; Aufbau: Version(1) | Nonce(12) | Tag(16) | Chiffretext, Base64
function encryptField(plain, context = 'feld') {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dataKey(), iv);
  cipher.setAAD(Buffer.from(`studenthub:${context}:v1`));
  const ct = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), ct]).toString('base64');
}
function decryptField(encoded, context = 'feld') {
  const buf = Buffer.from(String(encoded), 'base64');
  if (buf.length < 30 || buf[0] !== 1) throw new Error('Ungültiges verschlüsseltes Feld');
  const decipher = crypto.createDecipheriv('aes-256-gcm', dataKey(), buf.subarray(1, 13));
  decipher.setAAD(Buffer.from(`studenthub:${context}:v1`));
  decipher.setAuthTag(buf.subarray(13, 29));
  return Buffer.concat([decipher.update(buf.subarray(29)), decipher.final()]).toString('utf8');
}

// Nur ASCII-Adressen in üblicher Form; keine Zeilenumbrüche, keine Anführungszeichen, keine Kommentare
function normalizeEmail(input) {
  if (typeof input !== 'string') return null;
  const e = input.trim().toLowerCase();
  if (e.length < 6 || e.length > 254) return null;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(e)) return null;
  const [local] = e.split('@');
  if (local.startsWith('.') || local.endsWith('.') || e.includes('..')) return null;
  return e;
}

// Schlüssel für den Abgleich von Kontaktlisten: HMAC über den vom Browser gebildeten SHA-256-Wert; ohne Pepper nicht nachzurechnen
const matchKey = (clientHash) => hmac('contact-match', clientHash);

module.exports = { matchKey, randomToken, hashToken, emailLookup, safeEqualHex, encryptField, decryptField, normalizeEmail };
