// CV mit der eigenen KI auswerten (Spec 2026-12-11-profil-v2, 6.4): ein fester Prompt zum Kopieren und eine Prüfung der Antwort.
// Wir rufen keine KI auf. Die Antwort wird nur als Text gelesen (JSON.parse), nie ausgeführt oder als HTML gezeigt.
import { sanitizeProfile } from '../matching/profile.js';
import { containsPii } from './cvParse.js';

export const MAX_AI_CHARS = 60000;
const MAX_TRIES = 20; // so viele Anfänge "{" werden höchstens probiert

export function buildPrompt(categories = []) {
  const list = categories.length ? `\n  "categories": [nur aus dieser Liste: ${categories.join(', ')}],` : '';
  return `Lies den angehängten Lebenslauf und gib daraus genau ein JSON-Objekt zurück, ohne weiteren Text.

Regeln:
- Lass Name, E-Mail, Telefon, Adresse, Geburtsdatum und Foto komplett weg.
- Erfinde nichts. Was im Lebenslauf nicht steht, lässt du leer oder lässt es weg.
- Monate als "JJJJ-MM", Jahre als Zahl. "current": true, wenn es noch läuft.

Schema:
{
  "study": [{ "degree": "Bachelor|Master|Staatsexamen|Diplom|Promotion|Sonstiges", "subject": "", "university": "", "startYear": 2022, "endYear": null, "current": true }],
  "experience": [{ "kind": "Praktikum|Werkstudent|Vollzeit|Ehrenamt|Projekt|Sonstiges", "organization": "", "role": "", "startMonth": "2024-03", "endMonth": null, "current": false, "keywords": ["höchstens 8 Schlagworte"] }],
  "skills": [{ "name": "", "level": 1 }],
  "languages": [{ "name": "", "level": "A1|A2|B1|B2|C1|C2|Muttersprache" }]${categories.length ? ',' : ''}${list}
}
Bei "skills" ist level 1 = Grundlagen, 2 = sicher, 3 = sehr gut.`;
}

// Sucht von jedem "{" an ein ausgeglichenes Objekt, das sich als JSON lesen lässt; das erste gilt.
export function firstJsonObject(text) {
  let tries = 0;
  for (let start = text.indexOf('{'); start !== -1 && tries < MAX_TRIES; start = text.indexOf('{', start + 1), tries++) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (c === '\\') i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        try {
          const value = JSON.parse(text.slice(start, i + 1));
          if (value && typeof value === 'object' && !Array.isArray(value)) return value;
        } catch {
          /* nächsten Anfang probieren */
        }
        break;
      }
    }
  }
  return null;
}

export const AI_ERRORS = {
  empty: 'Bitte füge zuerst die Antwort deiner KI ein.',
  'too-long': 'Die Antwort ist zu lang. Bitte füge nur das JSON ein.',
  'no-json': 'In dem Text steckt kein lesbares JSON. Bitte kopiere die ganze Antwort deiner KI, mit den geschweiften Klammern.',
  'nothing-usable': 'Das JSON enthält keine Angaben, die wir übernehmen können (Studium, Erfahrung, Fähigkeiten, Sprachen, Interessen).',
};

export class AiJsonError extends Error {
  constructor(code) {
    super(AI_ERRORS[code]);
    this.code = code;
  }
}

// Gibt { study, experience, skills, languages, categories } zurück, bereinigt wie beim Speichern.
// Nur diese fünf Felder werden gelesen; alles andere (auch "__proto__") bleibt außen vor.
export function parseAiJson(text, { categories } = {}) {
  const raw = String(text ?? '');
  if (!raw.trim()) throw new AiJsonError('empty');
  if (raw.length > MAX_AI_CHARS) throw new AiJsonError('too-long');
  const obj = firstJsonObject(raw);
  if (!obj) throw new AiJsonError('no-json');
  const pick = (k) => (Object.hasOwn(obj, k) ? obj[k] : undefined);
  const clean = sanitizeProfile(
    { study: pick('study'), experience: pick('experience'), skills: pick('skills'), languages: pick('languages'), categories: pick('categories') },
    { categories },
  );
  // Dieselbe Regel wie beim CV-Text: Einträge mit Kontaktdaten, Geburtsdatum oder Adresse in irgendeinem Textfeld fallen weg
  const noPii = (list) => list.filter((item) => !Object.values(item).flat().some((v) => typeof v === 'string' && containsPii(v)));
  const result = { study: noPii(clean.study), experience: noPii(clean.experience), skills: noPii(clean.skills), languages: noPii(clean.languages), categories: clean.categories };
  if (!Object.values(result).some((l) => l.length)) throw new AiJsonError('nothing-usable');
  return result;
}
