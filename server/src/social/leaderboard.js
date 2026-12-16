// Rangliste: nur Mitglieder, die sie ausdrücklich freigegeben haben (Spec 2026-12-14-vernetzen-rangliste).
const db = require('../db/index');
const { levelFor } = require('../xp/rules');

const WEEK = 7 * 86_400_000;
const TOP = 50;
const SCOPES = ['alle', 'gruppe', 'kontakte'];
const PERIODS = ['woche', 'gesamt'];

function board(viewerId, { scope = 'alle', period = 'woche' } = {}, now = Date.now()) {
  if (!SCOPES.includes(scope) || !PERIODS.includes(period)) return null;
  const from = period === 'woche' ? now - WEEK : 0;
  const origin = db.prepare('SELECT origin_code_id FROM users WHERE id = ?').get(viewerId)?.origin_code_id ?? null;
  if (scope === 'gruppe' && origin === null) return { scope, period, entries: [], me: null, noGroup: true };
  const rows = db
    .prepare(
      `SELECT p.user_id, p.public_id, p.display_name, p.display_name_key,
         COALESCE((SELECT SUM(x.points) FROM xp_ledger x WHERE x.user_id = p.user_id AND x.created_at >= @from), 0) AS xp,
         COALESCE((SELECT SUM(x.points) FROM xp_ledger x WHERE x.user_id = p.user_id), 0) AS total
       FROM public_profiles p
       JOIN member_visibility v ON v.user_id = p.user_id
       JOIN users u ON u.id = p.user_id
       LEFT JOIN member_network n ON n.user_id = p.user_id
       WHERE v.show_profile = 1 AND p.hidden_by_admin = 0 AND u.status = 'active'
         AND (v.show_leaderboard = 1 OR (@contacts = 1 AND COALESCE(n.leaderboard_contacts, 0) = 1))
         AND (@group = 0 OR u.origin_code_id = @origin)
         AND (@contacts = 0 OR p.user_id = @viewer OR p.user_id IN (SELECT CASE WHEN c.user_a = @viewer THEN c.user_b ELSE c.user_a END FROM connections c WHERE (c.user_a = @viewer OR c.user_b = @viewer) AND c.status = 'confirmed'))
         AND (p.user_id = @viewer OR NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = @viewer AND b.blocked_user_id = p.user_id) OR (b.user_id = p.user_id AND b.blocked_user_id = @viewer)))`,
    )
    .all({ from, group: scope === 'gruppe' ? 1 : 0, origin, contacts: scope === 'kontakte' ? 1 : 0, viewer: viewerId })
    .filter((r) => r.xp > 0 || r.user_id === viewerId)
    .sort((a, b) => b.xp - a.xp || a.display_name_key.localeCompare(b.display_name_key));
  let rank = 0;
  let last = null;
  const ranked = rows.map((r, i) => {
    if (r.xp !== last) rank = i + 1;
    last = r.xp;
    return { rank, ...r };
  });
  const mine = ranked.find((r) => r.user_id === viewerId);
  return {
    scope,
    period,
    entries: ranked
      .filter((r) => r.xp > 0)
      .slice(0, TOP)
      .map((r) => ({ rank: r.rank, publicId: r.public_id, displayName: r.display_name, level: levelFor(r.total).level, xp: r.xp, self: r.user_id === viewerId })),
    // Den eigenen Rang sieht nur man selbst, und nur mit eigener Freigabe
    me: mine ? { rank: mine.xp > 0 ? mine.rank : null, xp: mine.xp } : null,
  };
}

module.exports = { board, SCOPES, PERIODS, TOP };
