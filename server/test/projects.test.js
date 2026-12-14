// Projekte und Empfehlungen (Spec 2026-12-14-projekte-empfehlungen).
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db/index');
const accessCodes = require('../src/auth/accessCodes');
const ledger = require('../src/xp/ledger');
const projects = require('../src/projects/service');
const { emailLookup } = require('../src/auth/crypto');

let server;
let base;
const u = {};
const ids = {};
const uid = (email) => db.prepare('SELECT id FROM users WHERE email_hmac = ?').get(emailLookup(email)).id;
const input = (extra = {}) => ({ title: 'Marktstudie Mensa', description: 'Wir werten gemeinsam eine Umfrage zu Mensapreisen aus.', category: 'Data', format: 'online', city: 'Berlin', skills: ['Excel'], maxMembers: 4, ...extra });
const HOUR = 3_600_000;

async function member(name, code, visible = true) {
  const email = `${name.toLowerCase()}@example.org`;
  const c = await registerAndLogin(base, email, code);
  const r = await c.put('/me/public-profile', { displayName: name, bio: '', studySubject: '', city: '', goalKinds: [], styleType: null });
  if (visible) assert.equal((await c.put('/me/visibility', { showProfile: true })).status, 200);
  u[name] = c;
  ids[name] = { pub: r.json.profile.publicId, uid: uid(email) };
}
// Das Projekt ist "alt genug" zum Abschließen
const age = (id) => db.prepare('UPDATE projects SET created_at = created_at - ? WHERE id = ?').run(48 * HOUR, id);

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const code = accessCodes.createCode({ label: 'P', maxUses: 50 });
  for (const n of ['Olga', 'Pia', 'Quint', 'Rita']) await member(n, code.code);
  await member('Stumm', code.code, false);
});
after(() => server.close());

test('Posten nur mit freigegebenem Profil; Eingaben werden geprüft', async () => {
  assert.equal((await u.Stumm.post('/me/projects', input())).status, 403);
  for (const bad of [{ title: 'ab' }, { description: 'kurz' }, { category: 'Zauberei' }, { format: 'mars' }, { maxMembers: 1 }, { maxMembers: 99 }, { description: 'Melde dich unter mail@example.org ok bitte' }, { skills: ['a', 'b', 'c', 'd', 'e', 'f'] }, { title: 'Siehe www.beispiel.de' }]) {
    assert.equal((await u.Olga.post('/me/projects', input(bad))).status, 400, JSON.stringify(bad));
  }
});

test('Obergrenzen: 3 neue je Tag, 3 offene gleichzeitig', async () => {
  const ok = [];
  for (let i = 0; i < 3; i += 1) ok.push((await u.Rita.post('/me/projects', input({ title: `Projekt Nummer ${i}` }))).status);
  assert.deepEqual(ok, [201, 201, 201]);
  assert.equal((await u.Rita.post('/me/projects', input())).status, 429);
});

test('Ablauf: bewerben, annehmen, abschließen, beidseitig bestätigen, XP erst bei zwei Bestätigten', async () => {
  const created = await u.Olga.post('/me/projects', input());
  const id = created.json.id;
  assert.equal((await u.Stumm.post(`/me/projects/${id}/apply`, {})).status, 403, 'ohne Profil kein Mitmachen');
  assert.equal((await u.Olga.post(`/me/projects/${id}/apply`, {})).status, 409, 'Inhaberin ist schon dabei');
  assert.equal((await u.Pia.post(`/me/projects/${id}/apply`, {})).status, 200);
  assert.equal((await u.Pia.post(`/me/projects/${id}/apply`, {})).status, 409, 'doppelt');
  assert.equal((await u.Olga.get(`/me/projects/${id}`)).json.applicants.length, 1);
  assert.equal((await u.Pia.get(`/me/projects/${id}`)).json.applicants, undefined, 'Bewerber sieht nur der Inhaber');
  assert.equal((await u.Quint.post(`/me/projects/${id}/members/${ids.Pia.pub}/accept`, {})).status, 404, 'nur der Inhaber entscheidet');
  assert.equal((await u.Olga.post(`/me/projects/${id}/complete`, {})).status, 409, 'noch niemand außer der Inhaberin dabei');
  const before = ledger.total(ids.Pia.uid);
  assert.equal((await u.Olga.post(`/me/projects/${id}/members/${ids.Pia.pub}/accept`, {})).status, 200);
  assert.equal(ledger.total(ids.Pia.uid), before + 5, 'Zusage angenommen: +5 XP');
  assert.equal((await u.Olga.post(`/me/projects/${id}/complete`, {})).status, 409, 'vor 24 Stunden nicht abschließbar');
  age(id);
  assert.equal((await u.Pia.post(`/me/projects/${id}/complete`, {})).status, 404, 'nur der Inhaber schließt ab');
  const o0 = ledger.total(ids.Olga.uid);
  assert.equal((await u.Olga.post(`/me/projects/${id}/complete`, {})).status, 200);
  assert.equal(ledger.total(ids.Olga.uid), o0, 'allein keine XP');
  assert.equal((await u.Quint.post(`/me/projects/${id}/confirm`, {})).status, 404, 'Fremde können nicht bestätigen');
  assert.equal((await u.Pia.post(`/me/projects/${id}/confirm`, {})).status, 200);
  assert.equal(ledger.total(ids.Pia.uid), before + 5 + 30);
  assert.equal(ledger.total(ids.Olga.uid), o0 + 30 + 5, 'Inhaberin: Abschluss plus Bonus');
  assert.equal((await u.Pia.post(`/me/projects/${id}/confirm`, {})).status, 409, 'nicht doppelt');
  assert.equal((await u.Olga.post(`/me/projects/${id}/close`, {})).status, 409, 'abgeschlossen bleibt abgeschlossen');
  const prof = (await u.Quint.get(`/me/profiles/${ids.Pia.pub}`)).json;
  assert.deepEqual(prof.projects.map((p) => p.title), ['Marktstudie Mensa']);
});

test('Empfehlungen: nur zwischen Bestätigten, sichtbar erst nach Freigabe, XP genau einmal', async () => {
  const id = db.prepare("SELECT id FROM projects WHERE title = 'Marktstudie Mensa'").get().id;
  const text = 'Pia hat die Auswertung zuverlässig und klar strukturiert erledigt.';
  assert.equal((await u.Quint.post(`/me/projects/${id}/recommendations`, { recipient: ids.Pia.pub, text })).status, 403, 'Außenstehende können nicht empfehlen')
  assert.equal((await u.Olga.post(`/me/projects/${id}/recommendations`, { recipient: ids.Olga.pub, text })).status, 400, 'nicht sich selbst');
  assert.equal((await u.Olga.post(`/me/projects/${id}/recommendations`, { recipient: ids.Pia.pub, text: 'kurz' })).status, 400);
  assert.equal((await u.Olga.post(`/me/projects/${id}/recommendations`, { recipient: ids.Pia.pub, text: 'Schreib mir an pia@example.org, sie ist super gut gewesen.' })).status, 400);
  const w = await u.Olga.post(`/me/projects/${id}/recommendations`, { recipient: ids.Pia.pub, text });
  assert.equal(w.status, 201, w.text);
  assert.equal((await u.Olga.post(`/me/projects/${id}/recommendations`, { recipient: ids.Pia.pub, text })).status, 409, 'doppelt');
  const seen = (await u.Quint.get(`/me/profiles/${ids.Pia.pub}`)).json.recommendations;
  assert.deepEqual(seen, [], 'vor der Freigabe unsichtbar');
  const inbox = (await u.Pia.get('/me/recommendations')).json.received;
  assert.equal(inbox[0].status, 'pending');
  assert.equal((await u.Olga.post(`/me/recommendations/${inbox[0].id}/approve`, {})).status, 404, 'nur die empfohlene Person gibt frei');
  const before = [ledger.total(ids.Pia.uid), ledger.total(ids.Olga.uid)];
  assert.equal((await u.Pia.post(`/me/recommendations/${inbox[0].id}/approve`, {})).status, 200);
  assert.equal((await u.Pia.post(`/me/recommendations/${inbox[0].id}/approve`, {})).status, 409);
  assert.deepEqual([ledger.total(ids.Pia.uid), ledger.total(ids.Olga.uid)], [before[0] + 10, before[1] + 2]);
  const shown = (await u.Quint.get(`/me/profiles/${ids.Pia.pub}`)).json.recommendations;
  assert.equal(shown[0].authorName, 'Olga');
  assert.equal(shown[0].text, text);
  // Zurückziehen macht sie unsichtbar; die XP bleiben (einmalig je Empfehlung), sonst wäre XP-Farmen möglich
  const after = [ledger.total(ids.Pia.uid), ledger.total(ids.Olga.uid)];
  assert.equal((await u.Olga.delete(`/me/recommendations/${inbox[0].id}`)).status, 200);
  assert.deepEqual((await u.Quint.get(`/me/profiles/${ids.Pia.pub}`)).json.recommendations, []);
  assert.deepEqual([ledger.total(ids.Pia.uid), ledger.total(ids.Olga.uid)], after);
});

test('Empfehlung nur nach bestätigtem Abschluss beider', async () => {
  const id = (await u.Pia.post('/me/projects', input({ title: 'Zweites Projekt' }))).json.id;
  await u.Quint.post(`/me/projects/${id}/apply`, {});
  await u.Pia.post(`/me/projects/${id}/members/${ids.Quint.pub}/accept`, {});
  age(id);
  await u.Pia.post(`/me/projects/${id}/complete`, {});
  const text = 'Quint hat verlässlich geliefert und das Team gut zusammengehalten.';
  assert.equal((await u.Pia.post(`/me/projects/${id}/recommendations`, { recipient: ids.Quint.pub, text })).status, 403, 'Quint hat noch nicht bestätigt');
  await u.Quint.post(`/me/projects/${id}/confirm`, {});
  assert.equal((await u.Pia.post(`/me/projects/${id}/recommendations`, { recipient: ids.Quint.pub, text })).status, 201);
  const detail = (await u.Pia.get(`/me/projects/${id}`)).json;
  assert.equal(detail.candidates.length, 0, 'Quint ist schon empfohlen');
});

test('Frist, Wochengrenze und Platzgrenze', async () => {
  const id = (await u.Quint.post('/me/projects', input({ title: 'Kleines Projekt', maxMembers: 2 }))).json.id;
  await u.Rita.post(`/me/projects/${id}/apply`, {});
  await u.Olga.post(`/me/projects/${id}/apply`, {});
  assert.equal((await u.Quint.post(`/me/projects/${id}/members/${ids.Rita.pub}/accept`, {})).status, 200);
  assert.equal((await u.Quint.post(`/me/projects/${id}/members/${ids.Olga.pub}/accept`, {})).status, 409, 'voll');
  age(id);
  await u.Quint.post(`/me/projects/${id}/complete`, {});
  assert.throws(() => projects.confirmCompletion(ids.Rita.uid, id, Date.now() + 31 * 86_400_000), /Frist/);
});

test('Sichtbarkeit: geschlossene und ausgeblendete Projekte, Blockieren, Melden, Löschen', async () => {
  const id = (await u.Pia.post('/me/projects', input({ title: 'Sichtbarkeitstest' }))).json.id;
  const open = () => u.Olga.get('/me/projects').then((r) => r.json.items.map((p) => p.id));
  assert.ok((await open()).includes(id));
  projects.setHidden(id, true);
  assert.ok(!(await open()).includes(id));
  assert.equal((await u.Olga.get(`/me/projects/${id}`)).status, 404);
  projects.setHidden(id, false);
  await u.Pia.put(`/me/blocks/${ids.Olga.pub}`, {});
  assert.ok(!(await open()).includes(id), 'Blockierte sehen das Projekt nicht');
  assert.equal((await u.Olga.post(`/me/projects/${id}/apply`, {})).status, 404);
  await u.Pia.delete(`/me/blocks/${ids.Olga.pub}`);
  assert.equal((await u.Olga.post('/me/reports', { kind: 'project', id: String(id), reason: 'spam' })).status, 200);
  assert.equal((await u.Olga.post('/me/reports', { kind: 'project', id: '99999', reason: 'spam' })).status, 404);
  await u.Pia.post(`/me/projects/${id}/close`, {});
  assert.equal((await u.Olga.get(`/me/projects/${id}`)).status, 404, 'geschlossen: nur Beteiligte');
  const exp = (await u.Pia.get('/auth/me/export')).json;
  assert.ok(Array.isArray(exp.projects) && exp.recommendations);
  const del = await u.Pia.delete('/auth/me');
  assert.ok([200, 204].includes(del.status));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects WHERE owner_id = ?').get(ids.Pia.uid).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM recommendations WHERE author_id = ? OR recipient_id = ?').get(ids.Pia.uid, ids.Pia.uid).n, 0);
});

test('Bewerbungs-Grenzen', async () => {
  const synth = (n) => Number(db.prepare("INSERT INTO users (email_enc, email_hmac, status, created_at) VALUES ('x', ?, 'active', 1)").run(`proj-synth-${n}`).lastInsertRowid);
  const me = ids.Rita.uid;
  for (let i = 0; i < 5; i += 1) {
    const o = synth(i);
    const pid = Number(db.prepare("INSERT INTO projects (owner_id, title, description, category, format, max_members, created_at) VALUES (?, 'x', 'y', 'Data', 'online', 4, ?)").run(o, Date.now()).lastInsertRowid);
    db.prepare("INSERT INTO project_members (project_id, user_id, role, status, created_at) VALUES (?, ?, 'member', 'applied', ?)").run(pid, me, Date.now());
  }
  const pid = (await u.Olga.post('/me/projects', input({ title: 'Noch ein Projekt' }))).json.id;
  assert.equal((await u.Rita.post(`/me/projects/${pid}/apply`, {})).status, 429);
});

test('Erfahrungssignal: nur eigene Daten, Projekte und Empfehlungen als Zahlen', async () => {
  const kid = db.prepare("SELECT id FROM projects WHERE title = 'Kleines Projekt'").get().id;
  projects.confirmCompletion(ids.Rita.uid, kid); // Rita bestätigt, Quint hat als Inhaber schon bestätigt
  const s = (await u.Quint.get('/me/signals')).json;
  assert.deepEqual(Object.keys(s).sort(), ['doneProjects', 'level', 'recommendations']);
  assert.ok(s.doneProjects.every((p) => Object.keys(p).sort().join() === 'category,skills'));
  assert.ok(s.doneProjects.length >= 1);
  assert.equal(typeof s.level, 'number');
  const anon = await fetch(`${base}/me/signals`);
  assert.equal(anon.status, 401);
});

test('Sicherheit: Namen nur bei Freigabe, ausgeblendete Projekte für Bewerber unsichtbar, Meldung verrät keine fremden Projekte', async () => {
  const id = (await u.Olga.post('/me/projects', input({ title: 'Namenstest' }))).json.id;
  await u.Quint.post(`/me/projects/${id}/apply`, {});
  await u.Olga.post(`/me/projects/${id}/members/${ids.Quint.pub}/accept`, {});
  const names = async () => (await u.Olga.get(`/me/projects/${id}`)).json.team.map((m) => m.displayName);
  assert.deepEqual(await names(), ['Olga', 'Quint']);
  await u.Quint.put('/me/visibility', { showProfile: false });
  assert.deepEqual(await names(), ['Olga', 'Mitglied'], 'zurückgenommene Freigabe zeigt keinen Namen mehr');
  await u.Quint.put('/me/visibility', { showProfile: true });
  projects.setHidden(id, true);
  assert.equal((await u.Quint.get(`/me/projects/${id}`)).status, 404, 'Mitglied sieht ausgeblendetes Projekt nicht');
  assert.equal((await u.Olga.get(`/me/projects/${id}`)).status, 404, 'auch die Inhaberin sieht es nicht mehr');
  assert.equal((await u.Rita.post('/me/reports', { kind: 'project', id: String(id), reason: 'spam' })).status, 404);
});
