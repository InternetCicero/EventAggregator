// Schritte für ein Ziel mit der eigenen KI vorschlagen (Spec 2026-12-14-ziele-level, Abschnitt 8):
// ein fester Prompt zum Kopieren und eine strenge Prüfung der Antwort. Wir rufen keine KI auf.
// Die Antwort wird nur als Text gelesen (JSON.parse), nie ausgeführt oder als HTML gezeigt.
import { LIMITS, cleanSteps } from '../matching/profile.js';
import { fold } from '../matching/normalize.js';
import { firstJsonObject } from './cvAi.js';
import { containsContactData } from './cvParse.js';

export const MAX_STEPS_AI_CHARS = 10000;
const MAX_HINT_SKILLS = 10;
const MAX_HINT_STUDY = 3;

// goal: { kind, field, horizon }; profile (optional): nur mitgegeben, wenn die Person es will
// (Studienfach und Namen der Fähigkeiten, nie Notizen, Erfahrung oder Kontaktdaten)
export function buildStepsPrompt(goal, profile = null) {
  const q = (v) => JSON.stringify(String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 80));
  const lines = [`- Ziel: ${q(goal?.kind)}`, `- Bereich: ${q(goal?.field) === '""' ? '(nicht angegeben)' : q(goal?.field)}`];
  if (goal?.horizon) lines.push(`- Bis wann: ${q(goal.horizon)}`);
  if (profile) {
    const subjects = (profile.study ?? []).map((s) => s.subject).filter((t) => t && !containsContactData(t)).slice(0, MAX_HINT_STUDY);
    const skills = (profile.skills ?? []).map((s) => s.name).filter((t) => t && !containsContactData(t)).slice(0, MAX_HINT_SKILLS);
    if (subjects.length) lines.push(`- Studienfach: ${subjects.map(q).join(', ')}`);
    if (skills.length) lines.push(`- Vorhandene Fähigkeiten: ${skills.map(q).join(', ')}`);
  }
  return `Ich bin Studierende(r) in Deutschland und möchte folgendes Ziel erreichen:
${lines.join('\n')}

Schlage mir 4 bis 6 konkrete, kleine und überprüfbare Schritte vor, in sinnvoller Reihenfolge. Jeder Schritt ist ein kurzer Satz mit höchstens ${LIMITS.stepText} Zeichen, den ich selbst abhaken kann ("Drei Fallstudien üben", nicht "Mehr lernen").

Gib genau ein JSON-Objekt zurück, ohne weiteren Text:
{ "steps": [ { "text": "" } ] }`;
}

export const STEPS_AI_ERRORS = {
  empty: 'Bitte füge zuerst die Antwort deiner KI ein.',
  'too-long': 'Die Antwort ist zu lang. Bitte füge nur das JSON ein.',
  'no-json': 'In dem Text steckt kein lesbares JSON. Bitte kopiere die ganze Antwort deiner KI, mit den geschweiften Klammern.',
  'nothing-usable': 'Das JSON enthält keine Schritte, die wir übernehmen können.',
  full: `Dieses Ziel hat schon ${LIMITS.goalSteps} Schritte. Entferne zuerst einen, dann passt ein neuer hinein.`,
};

export class StepsAiError extends Error {
  constructor(code) {
    super(STEPS_AI_ERRORS[code]);
    this.code = code;
  }
}

// Gibt eine Liste neuer Schritte { text, done: false } zurück: nur aus dem Feld "steps" gelesen, auf die Grenzen gekürzt,
// ohne Kontaktdaten, ohne Doppelte (auch zu vorhandenen Schritten), höchstens so viele, wie noch hineinpassen.
// "done" aus der Antwort wird nie übernommen. Übernommen wird erst nach Auswahl durch die Person.
export function parseStepsJson(text, existing = []) {
  const raw = String(text ?? '');
  if (!raw.trim()) throw new StepsAiError('empty');
  if (raw.length > MAX_STEPS_AI_CHARS) throw new StepsAiError('too-long');
  const obj = firstJsonObject(raw);
  if (!obj) throw new StepsAiError('no-json');
  const room = LIMITS.goalSteps - existing.length;
  if (room <= 0) throw new StepsAiError('full');
  const list = Object.hasOwn(obj, 'steps') && Array.isArray(obj.steps) ? obj.steps.slice(0, 50) : [];
  const items = list.map((s) => (typeof s === 'string' ? { text: s } : s && typeof s === 'object' && !Array.isArray(s) ? { text: s.text } : null)).filter(Boolean);
  const have = new Set(existing.map((s) => fold(s.text)));
  const fresh = cleanSteps(items.map((i) => ({ text: i.text, done: false })))
    .filter((s) => !containsContactData(s.text) && !have.has(fold(s.text)))
    .slice(0, room);
  if (!fresh.length) throw new StepsAiError('nothing-usable');
  return fresh;
}
