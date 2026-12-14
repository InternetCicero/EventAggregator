// XP-Ledger: nur der Server schreibt, jede Buchung ist über (Nutzer, Art, Bezug) einmalig.
const db = require('../db/index');
const { XP, levelFor } = require('./rules');

const insert = db.prepare('INSERT OR IGNORE INTO xp_ledger (user_id, kind, ref, points, created_at) VALUES (?, ?, ?, ?, ?)');

// Gibt die vergebenen Punkte zurück (0, wenn die Buchung schon existierte)
function award(userId, kind, ref, now = Date.now()) {
  const points = XP[kind];
  if (!Number.isInteger(points)) throw new Error(`Unbekannte XP-Art: ${kind}`);
  return insert.run(userId, kind, String(ref), points, now).changes ? points : 0;
}

const total = (userId) => db.prepare('SELECT COALESCE(SUM(points), 0) AS t FROM xp_ledger WHERE user_id = ?').get(userId).t;
const since = (userId, from) => db.prepare('SELECT COALESCE(SUM(points), 0) AS t FROM xp_ledger WHERE user_id = ? AND created_at >= ?').get(userId, from).t;
const sinceKind = (userId, kind, from) => db.prepare('SELECT COALESCE(SUM(points), 0) AS t FROM xp_ledger WHERE user_id = ? AND kind = ? AND created_at >= ?').get(userId, kind, from).t;
const revoke = (userId, kinds, ref) => {
  const marks = kinds.map(() => '?').join(',');
  return db.prepare(`DELETE FROM xp_ledger WHERE user_id = ? AND ref = ? AND kind IN (${marks})`).run(userId, String(ref), ...kinds).changes;
};
const summary = (userId) => levelFor(total(userId));

module.exports = { award, total, since, sinceKind, revoke, summary };
