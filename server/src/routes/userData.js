// Merkliste und Profil im Konto (Spec 2026-12-08-konten, B9): gehört immer dem angemeldeten Nutzer aus der Sitzung.
const express = require('express');
const store = require('../auth/userData');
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

// Obergrenzen der Listen im Profil v2 (Spec 2026-12-11-profil-v2, Abschnitt 5)
const PROFILE_LISTS = { categories: 50, excludedCategories: 50, keywords: 15, formats: 3, study: 4, experience: 15, skills: 30, languages: 8, goals: 3 };

function profileProblem(data) {
  if (data.version !== 1 && data.version !== 2) return 'profile braucht version 1 oder 2';
  for (const [field, max] of Object.entries(PROFILE_LISTS)) {
    if (data[field] === undefined) continue;
    if (!Array.isArray(data[field]) || data[field].length > max) return `profile.${field} muss eine Liste mit höchstens ${max} Einträgen sein`;
  }
  // Eigene Schritte je Ziel (Spec 2026-12-14-ziele-level, Abschnitt 5): höchstens 8, Text 1 bis 100 Zeichen, done ist ein Wahrheitswert
  for (const goal of data.goals || []) {
    if (!goal || typeof goal !== 'object' || Array.isArray(goal)) return 'profile.goals braucht Objekte';
    if (goal.steps === undefined) continue;
    if (!Array.isArray(goal.steps) || goal.steps.length > 8) return 'profile.goals[].steps muss eine Liste mit höchstens 8 Einträgen sein';
    for (const step of goal.steps) {
      const ok =
        step && typeof step === 'object' && !Array.isArray(step) && typeof step.text === 'string' && step.text.trim().length >= 1 && Array.from(step.text).length <= 100 && typeof step.done === 'boolean' && Object.keys(step).every((k) => k === 'text' || k === 'done' || k === 'eventId') && (step.eventId === undefined || (Number.isInteger(step.eventId) && step.eventId > 0 && step.eventId < 1e9));
      if (!ok) return 'profile.goals[].steps braucht Einträge mit text (1 bis 100 Zeichen) und done (true oder false), optional eventId (ganze Zahl) und sonst nichts';
    }
  }
  return null;
}

function validate(kind, data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'data muss ein Objekt sein';
  if (!structureOk(data)) return 'data enthält unzulässige Werte';
  if (kind === 'saved' && (!Array.isArray(data.items) || data.items.length > 200)) return 'saved braucht eine Liste "items" mit höchstens 200 Einträgen';
  if (kind === 'profile') {
    const problem = profileProblem(data);
    if (problem) return problem;
  }
  if (Buffer.byteLength(JSON.stringify(data)) > LIMITS[kind]) return `data ist zu groß (höchstens ${LIMITS[kind] / 1024} kB)`;
  return null;
}

// Eigener Parser: der allgemeine Parser der App ist hier abgeschaltet, weil die Merkliste größer sein darf
router.use(requireSameSite, express.json({ limit: '300kb' }), requireUser, createLimiter({ windowMs: 60_000, max: 60, key: (req) => `u${req.auth.userId}` }));

router.use('/:kind', (req, res, next) => (Object.hasOwn(LIMITS, req.params.kind) ? next() : res.status(404).json({ error: 'Unbekannte Datenart' })));

router.get('/:kind', (req, res) => {
  res.json(store.get(req.auth.userId, req.params.kind) || { data: null, updatedAt: null });
});

router.put('/:kind', (req, res) => {
  const { data } = req.body || {};
  const problem = validate(req.params.kind, data);
  if (problem) return res.status(400).json({ error: problem });
  const updatedAt = store.put(req.auth.userId, req.params.kind, data);
  res.json({ ok: true, updatedAt });
});

router.delete('/:kind', (req, res) => {
  store.remove(req.auth.userId, req.params.kind);
  res.status(204).end();
});

module.exports = router;
