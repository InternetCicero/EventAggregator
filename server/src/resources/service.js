// Geschützte Ressourcen (Spec 2026-12-14-geschuetzte-ressourcen): Inhalt nur nach Freischaltung mit Punkten.
const fs = require('node:fs');
const path = require('node:path');
const db = require('../db/index');
const ledger = require('../xp/ledger');
const { SocialError } = require('../social/attendees');

const DIR = path.resolve(process.env.PROTECTED_DIR || path.join(__dirname, '../../protected'));
const ID_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;
const FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/;

// Katalog einmal laden und streng prüfen: nur bekannte Felder, Dateiname ohne Pfad, Link nur http(s)
function load() {
  let raw = [];
  try {
    raw = JSON.parse(fs.readFileSync(path.join(DIR, 'resources.json'), 'utf8'));
  } catch {
    return [];
  }
  const out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!r || !ID_RE.test(r.id) || typeof r.title !== 'string' || !Number.isInteger(r.cost) || r.cost < 0 || r.cost > 100000) continue;
    const base = { id: r.id, title: r.title.slice(0, 120), description: String(r.description ?? '').slice(0, 400), cost: r.cost, category: typeof r.category === 'string' ? r.category.slice(0, 40) : '' };
    if (r.type === 'datei' && FILE_RE.test(r.file ?? '') && fs.existsSync(path.join(DIR, r.file))) out.push({ ...base, type: 'datei', file: r.file });
    else if (r.type === 'link' && /^https:\/\/[^\s]+$/.test(r.url ?? '')) out.push({ ...base, type: 'link', url: r.url });
  }
  return out;
}
const catalog = load();
const find = (id) => (typeof id === 'string' ? catalog.find((r) => r.id === id) : undefined);

const spent = (userId) => db.prepare('SELECT COALESCE(SUM(cost), 0) AS t FROM unlocks WHERE user_id = ?').get(userId).t;
const balance = (userId) => ledger.total(userId) - spent(userId);
const unlockedIds = (userId) => new Set(db.prepare('SELECT resource_id FROM unlocks WHERE user_id = ?').all(userId).map((r) => r.resource_id));

function list(userId) {
  const open = unlockedIds(userId);
  return { balance: balance(userId), items: catalog.map(({ id, title, description, cost, type, category }) => ({ id, title, description, cost, type, category, unlocked: open.has(id) })) };
}

// Öffentliche Vorschau: nur Titel, Beschreibung, Preis, Art und Thema. Nie Datei, Pfad oder Link.
const teaser = () => catalog.map(({ id, title, description, cost, type, category }) => ({ id, title, description, cost, type, category }));

function unlock(userId, id, now = Date.now()) {
  const r = find(id);
  if (!r) throw new SocialError('Ressource nicht gefunden', 404);
  return db.transaction(() => {
    if (db.prepare('SELECT 1 FROM unlocks WHERE user_id = ? AND resource_id = ?').get(userId, r.id)) throw new SocialError('Schon freigeschaltet.', 409);
    if (balance(userId) < r.cost) throw new SocialError(`Dafür fehlen noch ${r.cost - Math.max(0, balance(userId))} Punkte.`, 402);
    db.prepare("INSERT INTO unlocks (user_id, resource_id, cost, source, created_at) VALUES (?, ?, ?, 'points', ?)").run(userId, r.id, r.cost, now);
    return { ok: true, balance: balance(userId) };
  })();
}

// Liefert den Inhalt nur bei Freischaltung: { type:'link', url } oder { type:'datei', path, name }
function content(userId, id) {
  const r = find(id);
  if (!r || !unlockedIds(userId).has(r.id)) throw new SocialError('Ressource nicht gefunden', 404);
  if (r.type === 'link') return { type: 'link', url: r.url };
  let full;
  try {
    full = fs.realpathSync(path.resolve(DIR, r.file)); // Symlinks auflösen, dann erst prüfen
  } catch {
    throw new SocialError('Ressource nicht gefunden', 404);
  }
  if (!full.startsWith(fs.realpathSync(DIR) + path.sep)) throw new SocialError('Ressource nicht gefunden', 404);
  return { type: 'datei', path: full, name: r.file };
}

const stats = () => catalog.map((r) => ({ id: r.id, title: r.title, cost: r.cost, unlocks: db.prepare('SELECT COUNT(*) AS n FROM unlocks WHERE resource_id = ?').get(r.id).n }));

module.exports = { list, teaser, unlock, content, balance, stats, find };
