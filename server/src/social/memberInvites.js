// Einladungen durch Mitglieder (Spec 2026-12-15-netzwerk-zielbild, Stufe J8): Jedes Mitglied darf ab Level 2 insgesamt 5 Personen
// auf die Plattform einladen. Eine Einladung ist ein normaler Zugangscode (einmal nutzbar, ohne Ablauf) mit Besitzer. Zurückgezogene
// Einladungen geben den Platz zurück, eingelöste sind verbraucht. Die E-Mail der eingeladenen Person sieht die einladende nie.
const db = require('../db/index');
const accessCodes = require('../auth/accessCodes');
const users = require('../auth/users');
const ledger = require('../xp/ledger');
const connections = require('./connections');
const { SocialError } = require('./attendees');

const DEFAULT_QUOTA = 5;
const MIN_LEVEL = 2;
const LABEL = 'Einladung eines Mitglieds';

const stateOf = (row) => (row.revoked_at ? 'zurueckgezogen' : row.uses >= 1 ? 'eingeloest' : 'offen');
const publicOf = (userId) => db.prepare('SELECT public_id, display_name FROM public_profiles WHERE user_id = ? AND hidden_by_admin = 0').get(userId);

function standing(userId) {
  const user = users.getById(userId);
  if (!user || user.status !== 'active') throw new SocialError('Nur aktive Mitglieder können einladen.', 403);
  const level = ledger.summary(userId).level;
  const used = db.prepare('SELECT COUNT(*) AS n FROM access_codes WHERE owner_user_id = ? AND revoked_at IS NULL').get(userId).n;
  const quota = user.invite_quota;
  return { user, level, quota, used, left: Math.max(0, quota - used), eligible: level >= MIN_LEVEL };
}

// Übersicht für „Einladen“. Den Namen einer eingelösten Einladung sieht man erst, wenn man verbunden ist.
function status(userId) {
  const s = standing(userId);
  const rows = db.prepare('SELECT * FROM access_codes WHERE owner_user_id = ? ORDER BY id DESC').all(userId);
  const items = rows.map((row) => {
    const state = stateOf(row);
    const item = { id: row.id, state, createdAt: row.created_at };
    if (state === 'offen') item.code = accessCodes.decryptOwned(row);
    if (state === 'eingeloest') {
      const redeemer = db.prepare("SELECT id FROM users WHERE invited_code_id = ? AND status = 'active'").get(row.id);
      const profile = redeemer && connections.stateWith(userId, redeemer.id) === 'connected' ? publicOf(redeemer.id) : null;
      if (profile) item.member = { publicId: profile.public_id, displayName: profile.display_name };
    }
    return item;
  });
  return { quota: s.quota, used: s.used, left: s.left, minLevel: MIN_LEVEL, level: s.level, eligible: s.eligible, items };
}

function create(userId, now = Date.now()) {
  const s = standing(userId);
  if (!s.eligible) throw new SocialError(`Einladen kannst du ab Level ${MIN_LEVEL}.`, 403);
  if (s.left < 1) throw new SocialError('Du hast alle deine Einladungen vergeben.', 409);
  const created = accessCodes.createCode({
    label: LABEL,
    maxUses: 1,
    now,
    owner: { userId, groupCodeId: s.user.origin_code_id ?? null, groupLabel: s.user.origin_label ?? null },
  });
  return { id: created.id, code: created.code };
}

// Nur eine noch nicht eingelöste Einladung lässt sich zurückziehen
function revoke(userId, id, now = Date.now()) {
  const row = db.prepare('SELECT * FROM access_codes WHERE id = ? AND owner_user_id = ?').get(id, userId);
  if (!row || row.revoked_at) throw new SocialError('Einladung nicht gefunden.', 404);
  if (row.uses >= 1) throw new SocialError('Diese Einladung ist schon eingelöst.', 409);
  if (!accessCodes.revoke(id, now)) throw new SocialError('Einladung nicht gefunden.', 404);
  return status(userId);
}

// Aufruf bei der Aktivierung eines Kontos: XP für die einladende Person (nur wenn deren Konto noch aktiv ist)
function onActivated(newUserId, now = Date.now()) {
  const row = db.prepare('SELECT invited_by, invited_code_id FROM users WHERE id = ?').get(newUserId);
  if (!row?.invited_by) return 0;
  const inviter = users.getById(row.invited_by);
  if (!inviter || inviter.status !== 'active') return 0;
  return ledger.award(row.invited_by, 'invite_joined', `invite:${row.invited_code_id}`, now);
}

// Für den Admin: Kontingent setzen, offene Einladungen einer Person sperren
function setQuota(userId, quota) {
  if (!Number.isInteger(quota) || quota < 0 || quota > 100) throw new SocialError('Kontingent: ganze Zahl von 0 bis 100.', 400);
  return db.prepare('UPDATE users SET invite_quota = ? WHERE id = ?').run(quota, userId).changes === 1;
}
function revokeOpen(userId, now = Date.now()) {
  return db.prepare('UPDATE access_codes SET revoked_at = ? WHERE owner_user_id = ? AND revoked_at IS NULL AND uses = 0').run(now, userId).changes;
}

module.exports = { status, create, revoke, onActivated, setQuota, revokeOpen, DEFAULT_QUOTA, MIN_LEVEL };
