// Projekte: posten, mitmachen, gemeinsam abschließen (Spec 2026-12-14-projekte-empfehlungen).
const db = require('../db/index');
const ledger = require('../xp/ledger');
const profiles = require('../social/publicProfile');
const { SocialError } = require('../social/attendees');
const { hasContactData, cleanText } = require('../lib/contactFilter');

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const CATEGORIES = ['Data', 'Tech', 'Marketing', 'Gründung', 'Forschung', 'Kultur', 'Sonstiges'];
const FORMATS = ['online', 'onsite', 'hybrid'];
const LIMITS = { title: [4, 80], description: [20, 800], city: 40, skills: 5, skill: 30, minMembers: 2, maxMembers: 8, openPerOwner: 3, newPerDay: 3, applicationsPerDay: 10, openApplications: 5 };
const MIN_RUNTIME = DAY; // ein Projekt kann frühestens nach 24 Stunden abgeschlossen werden (gegen Eintragen im Minutentakt)
const CONFIRM_WINDOW = 30 * DAY;
const MAX_OWNER_BONUS_MEMBERS = 4;
const MAX_DONE_XP_PER_WEEK = 90; // höchstens 3 Projekte je Woche bringen XP
const MAX_JOIN_XP_PER_WEEK = 15;

const bad = (m, status = 400) => new SocialError(m, status);
const notFound = () => bad('Projekt nicht gefunden', 404);

const visibleSql = `EXISTS (SELECT 1 FROM member_visibility v JOIN public_profiles p ON p.user_id = v.user_id WHERE v.user_id = ? AND v.show_profile = 1 AND p.hidden_by_admin = 0)`;
const isVisibleMember = (userId) => Boolean(db.prepare(`SELECT ${visibleSql} AS ok`).get(userId).ok);
const nameOf = (userId) => db.prepare('SELECT public_id, display_name FROM public_profiles WHERE user_id = ?').get(userId);
const blocked = (a, b) => profiles.isBlocked(a, b);

function clean(input) {
  const title = cleanText(input?.title, 100);
  const description = cleanText(input?.description, 1000);
  const city = cleanText(input?.city, 80);
  const skills = Array.isArray(input?.skills) ? [...new Set(input.skills.map((s) => cleanText(s, 60)).filter(Boolean))] : [];
  if (title.length < LIMITS.title[0] || title.length > LIMITS.title[1]) throw bad(`Der Titel braucht ${LIMITS.title[0]} bis ${LIMITS.title[1]} Zeichen.`);
  if (description.length < LIMITS.description[0] || description.length > LIMITS.description[1]) throw bad(`Die Beschreibung braucht ${LIMITS.description[0]} bis ${LIMITS.description[1]} Zeichen.`);
  if (city.length > LIMITS.city) throw bad('Die Stadt ist zu lang.');
  if (skills.length > LIMITS.skills || skills.some((s) => s.length > LIMITS.skill)) throw bad(`Höchstens ${LIMITS.skills} Fähigkeiten mit je ${LIMITS.skill} Zeichen.`);
  for (const [label, text] of [['Titel', title], ['Beschreibung', description], ['Stadt', city], ...skills.map((s) => ['Fähigkeit', s])]) {
    if (hasContactData(text)) throw bad(`${label}: Keine Links, E-Mail-Adressen oder Telefonnummern.`);
  }
  if (!CATEGORIES.includes(input?.category)) throw bad('Unbekannte Kategorie.');
  if (!FORMATS.includes(input?.format)) throw bad('Unbekanntes Format.');
  const maxMembers = Number(input?.maxMembers);
  if (!Number.isInteger(maxMembers) || maxMembers < LIMITS.minMembers || maxMembers > LIMITS.maxMembers) throw bad(`Die Gruppengröße (mit dir) liegt zwischen ${LIMITS.minMembers} und ${LIMITS.maxMembers}.`);
  return { title, description, city, skills, category: input.category, format: input.format, maxMembers };
}

function create(userId, input, now = Date.now()) {
  if (!isVisibleMember(userId)) throw bad('Für Projekte brauchst du ein freigegebenes öffentliches Profil (Ich → Sichtbarkeit).', 403);
  const c = clean(input);
  return db.transaction(() => {
    if (db.prepare('SELECT COUNT(*) AS n FROM projects WHERE owner_id = ? AND created_at >= ?').get(userId, now - DAY).n >= LIMITS.newPerDay) throw bad(`Höchstens ${LIMITS.newPerDay} neue Projekte je Tag.`, 429);
    if (db.prepare("SELECT COUNT(*) AS n FROM projects WHERE owner_id = ? AND status IN ('open','running')").get(userId).n >= LIMITS.openPerOwner) throw bad(`Höchstens ${LIMITS.openPerOwner} offene Projekte gleichzeitig.`, 429);
    const id = Number(
      db.prepare('INSERT INTO projects (owner_id, title, description, category, format, city, skills, max_members, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(userId, c.title, c.description, c.category, c.format, c.city, JSON.stringify(c.skills), c.maxMembers, now).lastInsertRowid,
    );
    db.prepare("INSERT INTO project_members (project_id, user_id, role, status, created_at, joined_at) VALUES (?, ?, 'owner', 'accepted', ?, ?)").run(id, userId, now, now);
    return { id };
  })();
}

const acceptedCount = (projectId) => db.prepare("SELECT COUNT(*) AS n FROM project_members WHERE project_id = ? AND status = 'accepted'").get(projectId).n;
const memberRow = (projectId, userId) => db.prepare('SELECT * FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId);
const projectRow = (id) => (Number.isInteger(id) && id > 0 ? db.prepare('SELECT * FROM projects WHERE id = ?').get(id) : null);

// Darf diese Person das Projekt sehen?
function canSee(viewerId, p) {
  if (p.hidden_by_admin) return false; // vom Betreiber ausgeblendet: für niemanden sichtbar, auch nicht für den Inhaber
  if (p.owner_id !== viewerId && blocked(viewerId, p.owner_id)) return false;
  if (p.owner_id === viewerId) return true;
  const m = memberRow(p.id, viewerId);
  if (m && ['accepted', 'applied'].includes(m.status)) return true;
  if (p.status === 'closed') return false;
  return isVisibleMember(p.owner_id);
}

function shape(p, viewerId) {
  const owner = nameOf(p.owner_id);
  const mine = memberRow(p.id, viewerId);
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    category: p.category,
    format: p.format,
    city: p.city,
    skills: JSON.parse(p.skills || '[]'),
    maxMembers: p.max_members,
    status: p.status,
    members: acceptedCount(p.id),
    owner: owner && (p.owner_id === viewerId || (isVisibleMember(p.owner_id) && !blocked(viewerId, p.owner_id))) ? { publicId: owner.public_id, displayName: owner.display_name } : null,
    createdAt: p.created_at,
    completedAt: p.completed_at,
    mine: p.owner_id === viewerId ? 'owner' : mine?.status ?? null,
    hidden: Boolean(p.hidden_by_admin),
  };
}

function list(viewerId, { scope = 'offen', category, format } = {}) {
  if (scope === 'meine') {
    const rows = db
      .prepare(`SELECT p.* FROM projects p JOIN project_members m ON m.project_id = p.id WHERE m.user_id = ? AND m.status IN ('applied','accepted') AND p.hidden_by_admin = 0 ORDER BY p.id DESC LIMIT 100`)
      .all(viewerId);
    return { items: rows.map((p) => shape(p, viewerId)) };
  }
  const where = ["p.status = 'open'", 'p.hidden_by_admin = 0'];
  const args = [];
  if (CATEGORIES.includes(category)) {
    where.push('p.category = ?');
    args.push(category);
  }
  if (FORMATS.includes(format)) {
    where.push('p.format = ?');
    args.push(format);
  }
  const rows = db
    .prepare(
      `SELECT p.* FROM projects p WHERE ${where.join(' AND ')}
         AND EXISTS (SELECT 1 FROM member_visibility v JOIN public_profiles pp ON pp.user_id = v.user_id WHERE v.user_id = p.owner_id AND v.show_profile = 1 AND pp.hidden_by_admin = 0)
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ? AND b.blocked_user_id = p.owner_id) OR (b.user_id = p.owner_id AND b.blocked_user_id = ?))
       ORDER BY p.id DESC LIMIT 50`,
    )
    .all(...args, viewerId, viewerId);
  return { items: rows.map((p) => shape(p, viewerId)) };
}

function detail(viewerId, id) {
  const p = projectRow(id);
  if (!p || !canSee(viewerId, p)) throw notFound();
  const base = shape(p, viewerId);
  const isOwner = p.owner_id === viewerId;
  const rows = db.prepare('SELECT m.*, pp.public_id, pp.display_name FROM project_members m LEFT JOIN public_profiles pp ON pp.user_id = m.user_id WHERE m.project_id = ? ORDER BY m.created_at').all(p.id);
  // Namen nur, solange die Person ihr Profil freigegeben hat und niemand blockiert ist (sonst "Mitglied")
  const shown = (r) => r.user_id === viewerId || (isVisibleMember(r.user_id) && !blocked(viewerId, r.user_id));
  const person = (r) => ({ publicId: r.public_id && shown(r) ? r.public_id : null, displayName: r.display_name && shown(r) ? r.display_name : 'Mitglied', role: r.role, confirmed: Boolean(r.completion_confirmed_at) });
  const me = rows.find((r) => r.user_id === viewerId);
  const confirmedMe = Boolean(me?.completion_confirmed_at);
  return {
    ...base,
    team: rows.filter((r) => r.status === 'accepted').map(person),
    applicants: isOwner ? rows.filter((r) => r.status === 'applied').map((r) => ({ publicId: r.public_id && shown(r) ? r.public_id : null, displayName: r.display_name && shown(r) ? r.display_name : 'Mitglied' })) : undefined,
    canConfirm: p.status === 'done' && me?.status === 'accepted' && !confirmedMe && now() - p.completed_at <= CONFIRM_WINDOW,
    confirmedByMe: confirmedMe,
    canApply: p.status === 'open' && !me && isVisibleMember(viewerId) && base.members < p.max_members,
  };
}
const now = () => Date.now();

function apply(userId, id, at = Date.now()) {
  const p = projectRow(id);
  if (!p || !canSee(userId, p)) throw notFound();
  if (!isVisibleMember(userId)) throw bad('Zum Mitmachen brauchst du ein freigegebenes öffentliches Profil (Ich → Sichtbarkeit).', 403);
  if (p.status !== 'open') throw bad('Dieses Projekt nimmt keine Bewerbungen mehr an.', 409);
  return db.transaction(() => {
    if (memberRow(id, userId)) throw bad('Du bist schon dabei oder hast dich beworben.', 409);
    if (acceptedCount(id) >= p.max_members) throw bad('Das Projekt ist voll.', 409);
    if (db.prepare('SELECT COUNT(*) AS n FROM project_members WHERE user_id = ? AND role = ? AND created_at >= ?').get(userId, 'member', at - DAY).n >= LIMITS.applicationsPerDay) throw bad(`Höchstens ${LIMITS.applicationsPerDay} Bewerbungen je Tag.`, 429);
    if (db.prepare("SELECT COUNT(*) AS n FROM project_members WHERE user_id = ? AND status = 'applied'").get(userId).n >= LIMITS.openApplications) throw bad(`Höchstens ${LIMITS.openApplications} offene Bewerbungen. Warte auf Antworten oder ziehe eine zurück.`, 429);
    db.prepare("INSERT INTO project_members (project_id, user_id, role, status, created_at) VALUES (?, ?, 'member', 'applied', ?)").run(id, userId, at);
    return { ok: true };
  })();
}

function ownerProject(ownerId, id) {
  const p = projectRow(id);
  if (!p || p.owner_id !== ownerId || p.hidden_by_admin) throw notFound();
  return p;
}

function decide(ownerId, id, publicId, accept, at = Date.now()) {
  const p = ownerProject(ownerId, id);
  const target = profiles.userIdOfPublicId(publicId);
  if (!target) throw notFound();
  return db.transaction(() => {
    const m = memberRow(id, target);
    if (!m || m.status !== 'applied') throw notFound();
    if (!accept) {
      db.prepare("UPDATE project_members SET status = 'declined' WHERE project_id = ? AND user_id = ?").run(id, target);
      return { ok: true };
    }
    if (!isVisibleMember(target) || blocked(ownerId, target)) throw notFound();
    if (p.status !== 'open') throw bad('Das Projekt nimmt niemanden mehr auf.', 409);
    if (acceptedCount(id) >= p.max_members) throw bad('Das Projekt ist voll.', 409);
    db.prepare("UPDATE project_members SET status = 'accepted', joined_at = ? WHERE project_id = ? AND user_id = ?").run(at, id, target);
    if (ledger.sinceKind(target, 'project_joined', at - WEEK) < MAX_JOIN_XP_PER_WEEK) ledger.award(target, 'project_joined', id, at);
    return { ok: true };
  })();
}

function leave(userId, id) {
  const p = projectRow(id);
  const m = p && memberRow(id, userId);
  if (!m || m.role === 'owner' || !['applied', 'accepted'].includes(m.status)) throw notFound();
  if (p.status === 'done') throw bad('Das Projekt ist abgeschlossen.', 409);
  db.prepare("UPDATE project_members SET status = 'left' WHERE project_id = ? AND user_id = ?").run(id, userId);
  return { ok: true };
}

function setStatus(ownerId, id, action, at = Date.now()) {
  const p = ownerProject(ownerId, id);
  if (action === 'start') {
    if (p.status !== 'open') throw bad('Nur ein offenes Projekt kann starten.', 409);
    if (acceptedCount(id) < 2) throw bad('Zum Starten braucht das Projekt mindestens eine weitere Person.', 409);
    db.prepare("UPDATE projects SET status = 'running' WHERE id = ?").run(id);
  } else if (action === 'close') {
    if (!['open', 'running'].includes(p.status)) throw bad('Das Projekt ist schon beendet.', 409);
    db.prepare("UPDATE projects SET status = 'closed' WHERE id = ?").run(id);
    db.prepare("UPDATE project_members SET status = 'declined' WHERE project_id = ? AND status = 'applied'").run(id);
  } else if (action === 'complete') {
    if (!['open', 'running'].includes(p.status)) throw bad('Das Projekt ist schon beendet.', 409);
    if (acceptedCount(id) < 2) throw bad('Zum Abschließen braucht das Projekt mindestens eine weitere Person.', 409);
    if (at - p.created_at < MIN_RUNTIME) throw bad('Ein Projekt kann frühestens nach 24 Stunden abgeschlossen werden.', 409);
    db.transaction(() => {
      db.prepare("UPDATE projects SET status = 'done', completed_at = ? WHERE id = ?").run(at, id);
      db.prepare("UPDATE project_members SET status = 'declined' WHERE project_id = ? AND status = 'applied'").run(id);
      db.prepare('UPDATE project_members SET completion_confirmed_at = ? WHERE project_id = ? AND user_id = ?').run(at, id, ownerId);
    })();
  } else throw bad('Unbekannte Aktion.');
  return { ok: true, status: projectRow(id).status };
}

// XP erst, wenn mindestens zwei Beteiligte den Abschluss bestätigt haben
function settle(id, at) {
  const confirmed = db.prepare("SELECT user_id, role FROM project_members WHERE project_id = ? AND status = 'accepted' AND completion_confirmed_at IS NOT NULL ORDER BY completion_confirmed_at").all(id);
  if (confirmed.length < 2) return;
  const p = projectRow(id);
  for (const m of confirmed) {
    if (ledger.sinceKind(m.user_id, 'project_done', at - WEEK) < MAX_DONE_XP_PER_WEEK) ledger.award(m.user_id, 'project_done', id, at);
  }
  const members = confirmed.filter((m) => m.role !== 'owner').slice(0, MAX_OWNER_BONUS_MEMBERS);
  for (const m of members) ledger.award(p.owner_id, 'project_owner_bonus', `${id}:${m.user_id}`, at);
}

function confirmCompletion(userId, id, at = Date.now()) {
  const p = projectRow(id);
  const m = p && memberRow(id, userId);
  if (!m || m.status !== 'accepted' || p.status !== 'done' || p.hidden_by_admin) throw notFound();
  if (at - p.completed_at > CONFIRM_WINDOW) throw bad('Die Frist zum Bestätigen (30 Tage) ist abgelaufen.', 409);
  if (m.completion_confirmed_at) throw bad('Schon bestätigt.', 409);
  return db.transaction(() => {
    db.prepare('UPDATE project_members SET completion_confirmed_at = ? WHERE project_id = ? AND user_id = ?').run(at, id, userId);
    settle(id, at);
    return { ok: true };
  })();
}

// Abgeschlossene Projekte, die ein Mitglied bestätigt hat (für das öffentliche Profil und das Erfahrungssignal)
function doneProjects(userId) {
  return db
    .prepare(
      `SELECT p.id, p.title, p.category, p.skills FROM projects p JOIN project_members m ON m.project_id = p.id
       WHERE m.user_id = ? AND m.status = 'accepted' AND m.completion_confirmed_at IS NOT NULL AND p.status = 'done' AND p.hidden_by_admin = 0
         AND (SELECT COUNT(*) FROM project_members x WHERE x.project_id = p.id AND x.completion_confirmed_at IS NOT NULL) >= 2
       ORDER BY p.completed_at DESC LIMIT 20`,
    )
    .all(userId)
    .map((r) => ({ id: r.id, title: r.title, category: r.category, skills: JSON.parse(r.skills || '[]') }));
}

// Darf diese Person von dem Projekt wissen? (für Meldungen, damit sie keine Existenz verraten)
const visibleTo = (viewerId, id) => {
  const p = projectRow(id);
  return Boolean(p && canSee(viewerId, p));
};
const setHidden = (id, hidden) => db.prepare('UPDATE projects SET hidden_by_admin = ? WHERE id = ?').run(hidden ? 1 : 0, id).changes === 1;
const exists = (id) => Boolean(projectRow(id));

module.exports = { isVisibleMember, create, list, detail, apply, decide, leave, setStatus, confirmCompletion, doneProjects, setHidden, exists, visibleTo, projectRow, memberRow, CATEGORIES, FORMATS, LIMITS };
