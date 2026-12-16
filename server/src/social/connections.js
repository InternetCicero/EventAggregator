// Vernetzen mit gegenseitiger Bestätigung (Spec 2026-12-14-vernetzen-rangliste).
const db = require('../db/index');
const ledger = require('../xp/ledger');
const profiles = require('./publicProfile');
const { SocialError } = require('./attendees');
const notes = require('./notes');

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const MAX_REQUESTS_PER_DAY = 10;
const MAX_OPEN_REQUESTS = 100;
const MAX_CONNECTION_XP_PER_WEEK = 25; // höchstens 5 bestätigte Kontakte je Woche bringen XP

const pair = (x, y) => (x < y ? [x, y] : [y, x]);
const rowFor = (x, y) => {
  const [a, b] = pair(x, y);
  return db.prepare('SELECT * FROM connections WHERE user_a = ? AND user_b = ?').get(a, b);
};
const notFound = () => new SocialError('Mitglied nicht gefunden', 404);

// Nur sichtbare, nicht blockierte Mitglieder können Ziel einer Anfrage sein
function target(viewerId, publicId) {
  const id = profiles.userIdOfPublicId(publicId);
  if (!id || id === viewerId || profiles.isBlocked(viewerId, id)) throw notFound();
  if (!profiles.viewByPublicId(viewerId, publicId)) throw notFound();
  return id;
}

function confirmRow(row, now) {
  db.prepare("UPDATE connections SET status = 'confirmed', confirmed_at = ? WHERE id = ?").run(now, row.id);
  const ref = `${row.user_a}:${row.user_b}`;
  let a = 0;
  let b = 0;
  if (ledger.sinceKind(row.user_a, 'connection', now - WEEK) < MAX_CONNECTION_XP_PER_WEEK) a = ledger.award(row.user_a, 'connection', ref, now);
  if (ledger.sinceKind(row.user_b, 'connection', now - WEEK) < MAX_CONNECTION_XP_PER_WEEK) b = ledger.award(row.user_b, 'connection', ref, now);
  return { a, b };
}

function request(viewerId, publicId, now = Date.now()) {
  const other = target(viewerId, publicId);
  return db.transaction(() => {
    const existing = rowFor(viewerId, other);
    if (existing?.status === 'confirmed') throw new SocialError('Ihr seid schon vernetzt.', 409);
    if (existing?.status === 'declined') throw new SocialError('Anfrage nicht möglich.', 409);
    if (existing?.status === 'pending') {
      if (existing.requested_by === viewerId) throw new SocialError('Die Anfrage läuft schon.', 409);
      const got = confirmRow(existing, now); // die andere Seite hatte schon angefragt: gilt als Bestätigung
      return { status: 'connected', awarded: viewerId === existing.user_a ? got.a : got.b };
    }
    if (db.prepare('SELECT COUNT(*) AS n FROM connection_log WHERE user_id = ? AND created_at >= ?').get(viewerId, now - DAY).n >= MAX_REQUESTS_PER_DAY)
      throw new SocialError(`Höchstens ${MAX_REQUESTS_PER_DAY} Anfragen je Tag.`, 429);
    if (db.prepare("SELECT COUNT(*) AS n FROM connections WHERE requested_by = ? AND status = 'pending'").get(viewerId).n >= MAX_OPEN_REQUESTS)
      throw new SocialError('Zu viele offene Anfragen. Warte, bis jemand antwortet.', 429);
    const [a, b] = pair(viewerId, other);
    db.prepare("INSERT INTO connections (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, 'pending', ?)").run(a, b, viewerId, now);
    db.prepare('INSERT INTO connection_log (user_id, created_at) VALUES (?, ?)').run(viewerId, now); // bleibt auch nach Zurückziehen, sonst ließe sich das Tageslimit umgehen
    return { status: 'pending_out', awarded: 0 };
  })();
}

// Verbindung über einen Einladungscode: die einladende Seite hat vorab zugestimmt, die andere bestätigt gerade.
// Gibt die XP der zweiten Seite zurück; wirft 409, wenn die beiden schon vernetzt sind.
function connectDirect(inviterId, viewerId, now = Date.now()) {
  const existing = rowFor(inviterId, viewerId);
  if (existing?.status === 'confirmed') throw new SocialError('Ihr seid schon vernetzt.', 409);
  if (existing?.status === 'declined') throw notFound();
  let row = existing;
  if (!row) {
    const [a, b] = pair(inviterId, viewerId);
    const id = db.prepare("INSERT INTO connections (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, 'pending', ?)").run(a, b, inviterId, now).lastInsertRowid;
    row = db.prepare('SELECT * FROM connections WHERE id = ?').get(id);
  }
  const got = confirmRow(row, now);
  return viewerId === row.user_a ? got.a : got.b;
}

function accept(viewerId, publicId, now = Date.now()) {
  const other = target(viewerId, publicId); // Gegenüber muss noch sichtbar und nicht blockiert sein
  return db.transaction(() => {
    const row = rowFor(viewerId, other);
    if (!row || row.status !== 'pending' || row.requested_by === viewerId) throw notFound();
    const got = confirmRow(row, now);
    return { status: 'connected', awarded: viewerId === row.user_a ? got.a : got.b };
  })();
}

// Ablehnen: die anfragende Seite erfährt es nicht, sie sieht nur "ausstehend" bzw. "nicht möglich"
function decline(viewerId, publicId) {
  const other = profiles.userIdOfPublicId(publicId);
  if (!other) throw notFound();
  const row = rowFor(viewerId, other);
  if (!row || row.status !== 'pending' || row.requested_by === viewerId) throw notFound();
  db.prepare("UPDATE connections SET status = 'declined' WHERE id = ?").run(row.id);
  return { status: 'none' };
}

// Anfrage zurückziehen oder Kontakt trennen (XP bleiben, damit erneutes Vernetzen nichts bringt)
function remove(viewerId, publicId) {
  const other = profiles.userIdOfPublicId(publicId);
  if (!other) throw notFound();
  const row = rowFor(viewerId, other);
  if (!row || row.status === 'declined' || (row.status === 'pending' && row.requested_by !== viewerId)) throw notFound();
  db.prepare('DELETE FROM connections WHERE id = ?').run(row.id);
  return { status: 'none' };
}

function stateWith(viewerId, otherId) {
  const row = rowFor(viewerId, otherId);
  if (!row || row.status === 'declined') return row?.status === 'declined' && row.requested_by === viewerId ? 'pending_out' : 'none';
  if (row.status === 'confirmed') return 'connected';
  return row.requested_by === viewerId ? 'pending_out' : 'pending_in';
}

// Liste: Gegenüber nur, solange es sichtbar ist (Profil freigegeben, nicht ausgeblendet, nicht blockiert)
function list(viewerId) {
  const rows = db
    .prepare(
      `SELECT c.status, c.requested_by, c.confirmed_at, p.public_id, p.display_name, p.user_id AS other_id
       FROM connections c
       JOIN public_profiles p ON p.user_id = CASE WHEN c.user_a = ? THEN c.user_b ELSE c.user_a END
       JOIN member_visibility v ON v.user_id = p.user_id
       WHERE (c.user_a = ? OR c.user_b = ?) AND c.status <> 'declined' AND v.show_profile = 1 AND p.hidden_by_admin = 0
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ? AND b.blocked_user_id = p.user_id) OR (b.user_id = p.user_id AND b.blocked_user_id = ?))
       ORDER BY c.id DESC LIMIT 300`,
    )
    .all(viewerId, viewerId, viewerId, viewerId, viewerId);
  const shape = (r) => ({ publicId: r.public_id, displayName: r.display_name, level: ledger.summary(r.other_id).level });
  const withNote = (r) => ({ ...shape(r), note: notes.get(viewerId, r.other_id) });
  return {
    connected: rows.filter((r) => r.status === 'confirmed').map(withNote),
    incoming: rows.filter((r) => r.status === 'pending' && r.requested_by !== viewerId).map(shape),
    outgoing: rows.filter((r) => r.status === 'pending' && r.requested_by === viewerId).map(shape),
  };
}

// Zahl der offenen Anfragen an mich (für den Punkt am Menüpunkt „Netzwerk“); nur sichtbare, nicht blockierte Gegenüber
function countIncoming(viewerId) {
  return db
    .prepare(
      `SELECT COUNT(*) AS n FROM connections c
       JOIN public_profiles p ON p.user_id = CASE WHEN c.user_a = ? THEN c.user_b ELSE c.user_a END
       JOIN member_visibility v ON v.user_id = p.user_id
       WHERE (c.user_a = ? OR c.user_b = ?) AND c.status = 'pending' AND c.requested_by <> ? AND v.show_profile = 1 AND p.hidden_by_admin = 0
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ? AND b.blocked_user_id = p.user_id) OR (b.user_id = p.user_id AND b.blocked_user_id = ?))`,
    )
    .get(viewerId, viewerId, viewerId, viewerId, viewerId, viewerId).n + require('./introductions').countFor(viewerId) + require('./warmPaths').countFor(viewerId);
}

// Private Notiz zu einem verbundenen Mitglied
function setNote(viewerId, publicId, input) {
  const other = profiles.userIdOfPublicId(publicId);
  const row = other && rowFor(viewerId, other);
  if (!row || row.status !== 'confirmed') throw notFound();
  return { note: notes.set(viewerId, other, input) };
}

module.exports = { request, accept, decline, remove, list, stateWith, connectDirect, setNote, countIncoming, MAX_REQUESTS_PER_DAY };
