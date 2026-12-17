// Vorschläge „Du kennst vielleicht“ (Spec 2026-12-15-netzwerk-zielbild, Stufe J2): nur aus gemeinsamen Events und Projekten.
// Keine Suche, kein Verzeichnis: höchstens 10 Mitglieder, nur sichtbare, nicht blockierte, noch nicht verbundene.
const db = require('../db/index');
const ledger = require('../xp/ledger');

const MAX = 10;

function list(viewerId) {
  // Events: beide mit Zusage oder „war dabei“; das Gegenüber muss seine Teilnahme freigegeben haben
  const byEvents = db
    .prepare(
      `SELECT b.user_id AS other, COUNT(*) AS n
       FROM attendances a
       JOIN attendances b ON b.event_id = a.event_id AND b.user_id <> a.user_id
       JOIN member_visibility v ON v.user_id = b.user_id AND v.show_profile = 1 AND v.show_attendance = 1
       WHERE a.user_id = ? GROUP BY b.user_id`,
    )
    .all(viewerId);
  // Projekte: beide angenommene Mitglieder desselben Projekts
  const byProjects = db
    .prepare(
      `SELECT b.user_id AS other, COUNT(*) AS n
       FROM project_members a
       JOIN project_members b ON b.project_id = a.project_id AND b.user_id <> a.user_id AND b.status = 'accepted'
       JOIN projects pr ON pr.id = a.project_id AND pr.hidden_by_admin = 0
       WHERE a.user_id = ? AND a.status = 'accepted' GROUP BY b.user_id`,
    )
    .all(viewerId);
  const score = new Map();
  for (const r of byEvents) score.set(r.other, { events: r.n, projects: 0 });
  for (const r of byProjects) score.set(r.other, { events: score.get(r.other)?.events ?? 0, projects: r.n });
  // Einladungen (Stufe J8): wer dich eingeladen hat und wen du eingeladen hast
  const invitedBy = db.prepare('SELECT invited_by AS other FROM users WHERE id = ? AND invited_by IS NOT NULL').all(viewerId);
  const invitedByMe = db.prepare("SELECT id AS other FROM users WHERE invited_by = ? AND status = 'active'").all(viewerId);
  const invitePair = new Set([...invitedBy, ...invitedByMe].map((r) => r.other));
  for (const other of invitePair) score.set(other, { events: score.get(other)?.events ?? 0, projects: score.get(other)?.projects ?? 0 });
  if (score.size === 0) return { items: [] };
  const ids = [...score.keys()];
  const rows = db
    .prepare(
      `SELECT p.user_id, p.public_id, p.display_name
       FROM public_profiles p
       JOIN member_visibility v ON v.user_id = p.user_id AND v.show_profile = 1
       JOIN users u ON u.id = p.user_id AND u.status = 'active'
       WHERE p.user_id IN (${ids.map(() => '?').join(',')}) AND p.hidden_by_admin = 0
         AND NOT EXISTS (SELECT 1 FROM blocks bl WHERE (bl.user_id = ? AND bl.blocked_user_id = p.user_id) OR (bl.user_id = p.user_id AND bl.blocked_user_id = ?))
         AND NOT EXISTS (SELECT 1 FROM connections c WHERE (c.user_a = ? AND c.user_b = p.user_id) OR (c.user_b = ? AND c.user_a = p.user_id))`,
    )
    .all(...ids, viewerId, viewerId, viewerId, viewerId);
  const items = rows
    .map((r) => ({ publicId: r.public_id, displayName: r.display_name, level: ledger.summary(r.user_id).level, events: score.get(r.user_id).events, projects: score.get(r.user_id).projects, invited: invitePair.has(r.user_id) }))
    .sort((a, b) => Number(b.invited) - Number(a.invited) || b.projects * 3 + b.events - (a.projects * 3 + a.events) || a.displayName.localeCompare(b.displayName))
    .slice(0, MAX);
  return { items };
}

module.exports = { list, MAX };
