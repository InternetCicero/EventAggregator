// Merkliste und Profil im Konto (Spec 2026-12-08-konten, B9): gehört immer dem angemeldeten Nutzer aus der Sitzung.
const express = require('express');
const db = require('../db/index');
const { requireSameSite, requireUser } = require('../auth/middleware');
const { createLimiter } = require('../middleware/rateLimit');

const router = express.Router();
const LIMITS = { saved: 256 * 1024, profile: 64 * 1024 }; // Bytes (JSON)
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Grobe Strukturprüfung: nur einfache Werte, begrenzte Tiefe und Größe, keine gefährlichen Schlüssel
function structureOk(value, depth = 0) {
  if (depth > 8) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= 5000;
  if (Array.isArray(value)) return value.length <= 1000 && value.every((v) => structureOk(v, depth + 1));
  if (typeof value === 'object') {
    const keys = Object.keys(value);
    return keys.length <= 200 && keys.every((k) => !FORBIDDEN_KEYS.has(k) && k.length <= 100 && structureOk(value[k], depth + 1));
  }
  return false;
}

function validate(kind, data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'data muss ein Objekt sein';
  if (!structureOk(data)) return 'data enthält unzulässige Werte';
  if (kind === 'saved' && (!Array.isArray(data.items) || data.items.length > 200)) return 'saved braucht eine Liste "items" mit höchstens 200 Einträgen';
  if (Buffer.byteLength(JSON.stringify(data)) > LIMITS[kind]) return `data ist zu groß (höchstens ${LIMITS[kind] / 1024} kB)`;
  return null;
}

// Eigener Parser: der allgemeine Parser der App ist hier abgeschaltet, weil die Merkliste größer sein darf
router.use(requireSameSite, express.json({ limit: '300kb' }), requireUser, createLimiter({ windowMs: 60_000, max: 60, key: (req) => `u${req.auth.userId}` }));

router.use('/:kind', (req, res, next) => (Object.hasOwn(LIMITS, req.params.kind) ? next() : res.status(404).json({ error: 'Unbekannte Datenart' })));

router.get('/:kind', (req, res) => {
  const row = db.prepare('SELECT json, updated_at FROM user_data WHERE user_id = ? AND kind = ?').get(req.auth.userId, req.params.kind);
  res.json(row ? { data: JSON.parse(row.json), updatedAt: row.updated_at } : { data: null, updatedAt: null });
});

router.put('/:kind', (req, res) => {
  const { data } = req.body || {};
  const problem = validate(req.params.kind, data);
  if (problem) return res.status(400).json({ error: problem });
  const now = Date.now();
  db.prepare(
    `INSERT INTO user_data (user_id, kind, json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, kind) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`,
  ).run(req.auth.userId, req.params.kind, JSON.stringify(data), now);
  res.json({ ok: true, updatedAt: now });
});

router.delete('/:kind', (req, res) => {
  db.prepare('DELETE FROM user_data WHERE user_id = ? AND kind = ?').run(req.auth.userId, req.params.kind);
  res.status(204).end();
});

module.exports = router;
