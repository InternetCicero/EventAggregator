// Ablauf von Registrierung und Anmeldung (Spec 2026-12-08-konten, B3 bis B5, B21).
// Wichtig für die Sicherheit: Anfragen für unbekannte, gesperrte oder gedrosselte Adressen sehen von außen
// genauso aus wie echte (gleiche Antwort, gleiches Cookie, gleicher Datenbankaufwand), nur ohne Mail.
const crypto = require('node:crypto');
const db = require('../db/index');
const { randomToken, hashToken, safeEqualHex, emailLookup } = require('./crypto');
const { truncIp } = require('./securityLog');
const users = require('./users');
const accessCodes = require('./accessCodes');
const mailer = require('../mail/mailer');

const CODE_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 60_000;
// Drosselung der Anforderungen je Adresse: je (Adresse, Netz) höchstens 3 pro Stunde und eine pro Minute, insgesamt höchstens 30 pro Stunde.
// So kann ein Fremder von seiner IP aus das Konto eines anderen nicht für dessen Besitzer sperren (Spec B21).
const MAX_PER_EMAIL_AND_NET_HOUR = 3;
const MAX_PER_EMAIL_HOUR = 10; // 9 Adressen nötig, um die Mail-Obergrenze (90/h) auszuschöpfen
const HOUR = 3_600_000;

const randomLoginCode = () => String(crypto.randomInt(0, 100_000_000)).padStart(8, '0');
const codeHash = (requestId, code) => hashToken('code', `${requestId}:${code}`);

const insertChallenge = db.prepare(
  `INSERT INTO login_challenges (email_enc, email_hmac, purpose, code_hash, request_id_hash, ip_trunc, created_at, expires_at, access_code_id, user_id)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);

// Legt (wenn zulässig) eine Anfrage an und stößt den Mailversand an. Gibt immer eine Kennung für das Cookie zurück.
// target: { user, purpose, accessCodeId } bei zustellbarem Konto, sonst null
function issueChallenge({ email, target, presentedRequestId = null, ip = '', now = Date.now() }) {
  const net = truncIp(ip) || 'unbekannt';
  const emailHmac = emailLookup(email);
  const emailEnc = users.encryptEmail(email);
  const requestId = randomToken(32);

  const recent = db
    .prepare('SELECT request_id_hash FROM login_challenges WHERE email_hmac = ? AND ip_trunc = ? AND used_at IS NULL AND expires_at > ? AND created_at > ? LIMIT 1')
    .get(emailHmac, net, now, now - RESEND_AFTER_MS);
  const hourlyNet = db.prepare('SELECT COUNT(*) AS n FROM login_challenges WHERE email_hmac = ? AND ip_trunc = ? AND created_at > ?').get(emailHmac, net, now - HOUR).n;
  const hourlyAll = db.prepare('SELECT COUNT(*) AS n FROM login_challenges WHERE email_hmac = ? AND created_at > ?').get(emailHmac, now - HOUR).n;

  // Gedrosselt: vorhandene Anfragen bleiben unberührt (ein Fremder kann sie nicht entwerten), keine weitere Mail
  if (recent || hourlyNet >= MAX_PER_EMAIL_AND_NET_HOUR || hourlyAll >= MAX_PER_EMAIL_HOUR) {
    const mine = presentedRequestId && recent && safeEqualHex(hashToken('challenge', presentedRequestId), recent.request_id_hash);
    return { requestId: mine ? presentedRequestId : requestId };
  }

  const loginCode = randomLoginCode();
  const real = Boolean(target);
  insertChallenge.run(
    emailEnc,
    emailHmac,
    target ? target.purpose : 'login',
    codeHash(requestId, real ? loginCode : randomLoginCode()), // Attrappe: Code, den niemand kennt
    hashToken('challenge', requestId),
    net,
    now,
    now + CODE_TTL_MS,
    target ? target.accessCodeId ?? null : null,
    target ? target.user.id : null,
  );
  if (real) mailer.sendLoginCode(email, loginCode, target.purpose);
  return { requestId };
}

// Prüft den Einmalcode. Ergebnis: { ok:true, userId, purpose } oder { ok:false, reason }
// reason ist nur für das Protokoll gedacht; nach außen gibt es eine einheitliche Meldung.
function verifyChallenge({ requestId, code, now = Date.now() }) {
  const clean = typeof code === 'string' ? code.replace(/\s/g, '') : '';
  if (typeof requestId !== 'string' || requestId.length < 20 || requestId.length > 100) return { ok: false, reason: 'keine_anfrage' };
  const requestHash = hashToken('challenge', requestId);
  const run = db.transaction(() => {
    const row = db.prepare('SELECT * FROM login_challenges WHERE request_id_hash = ?').get(requestHash);
    if (!row || row.used_at || row.expires_at <= now || row.attempts >= MAX_ATTEMPTS) return { ok: false, reason: 'abgelaufen_oder_gesperrt' };
    const counted = db.prepare('UPDATE login_challenges SET attempts = attempts + 1 WHERE id = ? AND attempts < ? AND used_at IS NULL').run(row.id, MAX_ATTEMPTS);
    if (counted.changes !== 1) return { ok: false, reason: 'abgelaufen_oder_gesperrt' };
    const valid = /^\d{8}$/.test(clean) && safeEqualHex(codeHash(requestId, clean), row.code_hash);
    if (!valid || !row.user_id) return { ok: false, reason: 'falscher_code', userId: row.user_id };
    if (db.prepare('UPDATE login_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL').run(now, row.id).changes !== 1) {
      return { ok: false, reason: 'abgelaufen_oder_gesperrt' };
    }
    const user = users.getById(row.user_id);
    if (!user) return { ok: false, reason: 'konto_fehlt' };
    if (row.purpose === 'register') {
      if (user.status !== 'pending') return { ok: false, reason: 'konto_nicht_ausstehend', userId: user.id };
      if (!row.access_code_id || !accessCodes.consume(row.access_code_id, now)) return { ok: false, reason: 'zugangscode_nicht_mehr_gueltig', userId: user.id };
      db.prepare("UPDATE users SET status = 'active', activated_at = ?, last_login_at = ? WHERE id = ?").run(now, now, user.id);
      require('../social/memberInvites').onActivated(user.id, now);
    } else {
      if (user.status !== 'active') return { ok: false, reason: 'konto_nicht_aktiv', userId: user.id };
      db.prepare('UPDATE users SET last_login_at = ?, inactive_warned_at = NULL WHERE id = ?').run(now, user.id);
    }
    return { ok: true, userId: user.id, purpose: row.purpose };
  });
  return run();
}

module.exports = { issueChallenge, verifyChallenge, CODE_TTL_MS, MAX_ATTEMPTS };
