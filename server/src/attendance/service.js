// Zusage und "war dabei" (Spec 2026-12-14-teilnahme-xp). XP gibt es erst für "war dabei"; Zusagen zählen nichts.
const db = require('../db/index');
const eventsRepo = require('../db/eventsRepo');
const { encryptField, decryptField } = require('../auth/crypto');
const { hasContactData, cleanText } = require('../lib/contactFilter');
const ledger = require('../xp/ledger');

const DAY = 86_400_000;
const MAX_AGE_DAYS = 60; // so lange nach dem Event darf "war dabei" gesetzt werden
const MAX_PER_DAY = 3; // XP-wirksame Teilnahmen je Tag
const PROOF_MAX = 120;
const ctx = (userId, eventId) => `attendance:proof:${userId}:${eventId}`;
// Kalendertag in Deutschland (Events haben Ortszeit ohne Zeitzone)
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
const isoDay = (ms) => dayFmt.format(new Date(ms));
// Beginn des deutschen Kalendertags als Zeitstempel (nicht UTC-Mitternacht: zwischen 23 und 24 Uhr UTC ist es in Deutschland schon der nächste Tag)
function berlinDayStart(ms) {
  const day = isoDay(ms);
  let t = Date.parse(`${day}T00:00:00Z`) - 3 * 3600_000;
  while (isoDay(t) !== day) t += 3600_000;
  return t;
}

class RuleError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function view(row) {
  let proof = null;
  if (row.proof_enc) {
    try {
      proof = decryptField(row.proof_enc, ctx(row.user_id, row.event_id));
    } catch {
      proof = null;
    }
  }
  return { eventId: row.event_id, status: row.status, proof, title: row.event_title, start: row.event_start, category: row.event_category, attendedAt: row.attended_at };
}

const list = (userId) =>
  db
    .prepare('SELECT a.*, (SELECT COUNT(*) FROM attendance_confirmations c WHERE c.attendance_id = a.id) AS confirmations FROM attendances a WHERE a.user_id = ? ORDER BY a.event_start DESC, a.id DESC')
    .all(userId)
    .map((row) => ({ ...view(row), confirmations: row.confirmations }));
const get = (userId, eventId) => db.prepare('SELECT * FROM attendances WHERE user_id = ? AND event_id = ?').get(userId, eventId);

function cleanProof(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const text = cleanText(raw, PROOF_MAX);
  if (!text) return null;
  if (hasContactData(text)) throw new RuleError('Der Nachweis darf keine Links, E-Mail-Adressen oder Telefonnummern enthalten.');
  return text;
}

function set(userId, eventId, { status, proof } = {}, now = Date.now()) {
  if (!Number.isInteger(eventId) || eventId <= 0) throw new RuleError('Unbekanntes Event', 404);
  if (status !== 'going' && status !== 'attended') throw new RuleError('status muss "going" oder "attended" sein');
  const event = eventsRepo.getEvent(eventId);
  if (!event || event.status !== 'approved') throw new RuleError('Unbekanntes Event', 404);
  const cleanedProof = cleanProof(proof);
  if (cleanedProof && status !== 'attended') throw new RuleError('Ein Nachweis gehört zu "war dabei".');

  return db.transaction(() => {
    const existing = get(userId, eventId);
    if (status === 'going') {
      if (existing?.status === 'attended') throw new RuleError('Du hast dieses Event schon als besucht markiert.', 409);
      if (!existing) {
        db.prepare('INSERT INTO attendances (user_id, event_id, status, event_title, event_start, event_category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
          userId, eventId, 'going', event.title, event.start_date, event.category, now,
        );
      }
      return { status: 'going', awarded: 0 };
    }

    const startDay = String(event.start_date).slice(0, 10);
    if (startDay > isoDay(now)) throw new RuleError('"War dabei" geht erst ab dem Tag des Events.');
    if (Date.parse(`${startDay}T00:00:00Z`) < now - MAX_AGE_DAYS * DAY) throw new RuleError(`"War dabei" geht nur bis ${MAX_AGE_DAYS} Tage nach dem Event.`);

    if (!existing || existing.status !== 'attended') {
      const dayStart = berlinDayStart(now);
      const today = db.prepare("SELECT COUNT(*) AS n FROM attendances WHERE user_id = ? AND status = 'attended' AND attended_at >= ?").get(userId, dayStart).n;
      if (today >= MAX_PER_DAY) throw new RuleError(`Heute sind schon ${MAX_PER_DAY} Teilnahmen eingetragen. Morgen geht es weiter.`, 429);
    }
    const proofEnc = cleanedProof ? encryptField(cleanedProof, ctx(userId, eventId)) : existing?.proof_enc ?? null;
    if (existing) {
      db.prepare("UPDATE attendances SET status = 'attended', proof_enc = ?, attended_at = COALESCE(attended_at, ?) WHERE id = ?").run(proofEnc, now, existing.id);
    } else {
      db.prepare('INSERT INTO attendances (user_id, event_id, status, proof_enc, event_title, event_start, event_category, created_at, attended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        userId, eventId, 'attended', proofEnc, event.title, event.start_date, event.category, now, now,
      );
    }
    let awarded = ledger.award(userId, 'attend', eventId, now);
    if (proofEnc) awarded += ledger.award(userId, 'attend_proof', eventId, now);
    return { status: 'attended', awarded };
  })();
}

function remove(userId, eventId) {
  return db.transaction(() => {
    const done = db.prepare('DELETE FROM attendances WHERE user_id = ? AND event_id = ?').run(userId, eventId).changes;
    // Die XP-Buchungen bleiben bewusst bestehen: sie sind je Event einmalig, so lässt sich XP nicht durch Setzen und Entfernen vervielfachen
    return done > 0;
  })();
}

function stats(userId) {
  const attended = db.prepare("SELECT event_category AS category, event_start AS start FROM attendances WHERE user_id = ? AND status = 'attended'").all(userId);
  const byCategory = {};
  const byMonth = {};
  for (const a of attended) {
    const c = a.category || 'Sonstiges';
    byCategory[c] = (byCategory[c] || 0) + 1;
    const m = String(a.start).slice(0, 7);
    byMonth[m] = (byMonth[m] || 0) + 1;
  }
  const going = db.prepare("SELECT COUNT(*) AS n FROM attendances WHERE user_id = ? AND status = 'going'").get(userId).n;
  return {
    attended: attended.length,
    going,
    ...ledger.summary(userId),
    byCategory: Object.entries(byCategory).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    byMonth: Object.entries(byMonth).map(([month, count]) => ({ month, count })).sort((a, b) => (a.month < b.month ? -1 : 1)),
  };
}

module.exports = { list, set, remove, stats, RuleError, MAX_PER_DAY, MAX_AGE_DAYS, PROOF_MAX };
