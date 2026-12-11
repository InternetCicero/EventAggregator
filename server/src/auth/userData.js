// Merkliste und Profil im Konto, verschlüsselt mit DATA_KEY (Spec 2026-12-11-profil-v2, Abschnitt 9).
// Der Kontext bindet jeden Wert an Datenart und Nutzer: Eine Zeile lässt sich nicht unbemerkt
// einem anderen Konto oder einer anderen Datenart unterschieben.
const db = require('../db/index');
const { encryptField, decryptField } = require('./crypto');

const PREFIX = 'enc1:';
const context = (userId, kind) => `userdata:${kind}:${userId}`;

const seal = (userId, kind, data) => PREFIX + encryptField(JSON.stringify(data), context(userId, kind));

function open(userId, kind, stored) {
  if (typeof stored !== 'string' || !stored.startsWith(PREFIX)) throw new Error('Kontodaten sind nicht verschlüsselt');
  return JSON.parse(decryptField(stored.slice(PREFIX.length), context(userId, kind)));
}

function get(userId, kind) {
  const row = db.prepare('SELECT json, updated_at FROM user_data WHERE user_id = ? AND kind = ?').get(userId, kind);
  return row ? { data: open(userId, kind, row.json), updatedAt: row.updated_at } : null;
}

function put(userId, kind, data, now = Date.now()) {
  db.prepare(
    `INSERT INTO user_data (user_id, kind, json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, kind) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`,
  ).run(userId, kind, seal(userId, kind, data), now);
  return now;
}

function remove(userId, kind) {
  db.prepare('DELETE FROM user_data WHERE user_id = ? AND kind = ?').run(userId, kind);
}

function listForUser(userId) {
  return db
    .prepare('SELECT kind, json, updated_at FROM user_data WHERE user_id = ?')
    .all(userId)
    .map((row) => {
      // Eine unlesbare Zeile darf die Auskunft über die übrigen Daten nicht verhindern
      try {
        return { kind: row.kind, updatedAt: row.updated_at, data: open(userId, row.kind, row.json) };
      } catch {
        return { kind: row.kind, updatedAt: row.updated_at, data: null, error: 'nicht lesbar' };
      }
    });
}

// Einmalige Umstellung alter Klartext-Zeilen; läuft beim Start, bevor der Server Anfragen annimmt.
function encryptLegacyRows() {
  const rows = db.prepare('SELECT user_id, kind, json FROM user_data WHERE substr(json, 1, ?) <> ?').all(PREFIX.length, PREFIX);
  const update = db.prepare('UPDATE user_data SET json = ? WHERE user_id = ? AND kind = ? AND json = ?');
  let migrated = 0;
  let unreadable = 0;
  db.transaction(() => {
    for (const r of rows) {
      let data;
      try {
        data = JSON.parse(r.json);
      } catch {
        // Nicht lesbar und damit wertlos; löschen statt im Klartext liegen lassen. Der Server startet trotzdem.
        remove(r.user_id, r.kind);
        unreadable += 1;
        continue;
      }
      update.run(seal(r.user_id, r.kind, data), r.user_id, r.kind, r.json);
      migrated += 1;
    }
  })();
  if (unreadable) console.warn(`[sicherheit] ${unreadable} nicht lesbare Kontodaten-Zeilen gelöscht`);
  // Alte Klartext-Seiten können sonst in freien Seiten der Datei liegen bleiben
  if (migrated || unreadable) {
    db.exec('VACUUM');
    db.pragma('wal_checkpoint(TRUNCATE)');
  }
  return migrated;
}

module.exports = { get, put, remove, listForUser, encryptLegacyRows, PREFIX };
