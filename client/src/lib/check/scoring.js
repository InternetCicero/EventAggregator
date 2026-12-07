// Antworten -> Achsen, Typ und Profilvorschlag. Reine Funktionen, gleiche Antworten ergeben immer dasselbe Ergebnis.
import { AXIS_KEYS, HORIZONS, QUESTIONS } from './questions.js';
import { POLES, typeFor } from './types.js';

const MAX_CATEGORIES = 6;

// Bei Gleichstand auf einer Achse entscheidet der erste Ausschlag in der Reihenfolge der Fragen,
// ohne Ausschlag gilt dieser Standard. So bleibt der Typ eindeutig und nachvollziehbar.
const DEFAULT_POLE = { rahmen: 'struktur', austausch: 'netzwerken', tempo: 'ruhig' };

// Die gewählten Optionen je Frage als Liste
export function chosenOptions(question, answer) {
  if (question.type === 'multi') {
    const ids = Array.isArray(answer) ? answer : [];
    return question.options.filter((o) => ids.includes(o.id));
  }
  if (question.type === 'city') return [];
  return question.options.filter((o) => o.id === answer);
}

export function isComplete(answers) {
  return QUESTIONS.every((q) => {
    const a = answers?.[q.id];
    if (q.type === 'multi') return Array.isArray(a);
    if (q.type === 'city') return typeof a === 'string'; // "" = überall
    return typeof a === 'string' && q.options.some((o) => o.id === a);
  });
}

export function scoreAnswers(answers) {
  const scores = { rahmen: 0, austausch: 0, tempo: 0 };
  const first = { rahmen: 0, austausch: 0, tempo: 0 };
  for (const q of QUESTIONS) {
    for (const option of chosenOptions(q, answers?.[q.id])) {
      for (const axis of AXIS_KEYS) {
        const p = option.points?.[axis] || 0;
        scores[axis] += p;
        if (p !== 0 && first[axis] === 0) first[axis] = Math.sign(p);
      }
    }
  }
  const poles = [];
  const balanced = {};
  for (const axis of AXIS_KEYS) {
    const [low, high] = POLES[axis];
    const sign = scores[axis] !== 0 ? Math.sign(scores[axis]) : first[axis];
    balanced[axis] = scores[axis] === 0;
    poles.push(sign > 0 ? high : sign < 0 ? low : DEFAULT_POLE[axis]);
  }
  return { scores, poles, balanced };
}

// Vorschlag fürs Profil: Kategorien nach Häufigkeit (höchstens 6), Schlagwörter, Format, Stadt, Horizont
export function proposalFor(answers, { knownCategories } = {}) {
  const votes = new Map();
  let order = 0;
  const keywords = [];
  let format = { formats: [], acceptOnline: true };
  let horizonDays = 60;
  for (const q of QUESTIONS) {
    for (const option of chosenOptions(q, answers?.[q.id])) {
      for (const c of option.categories || []) {
        const v = votes.get(c) || { count: 0, order: order++ };
        v.count += 1;
        votes.set(c, v);
      }
      for (const k of option.keywords || []) if (!keywords.includes(k)) keywords.push(k);
      if (option.formats) format = { formats: [...option.formats], acceptOnline: option.acceptOnline !== false };
      if (HORIZONS.includes(option.horizon)) horizonDays = option.horizon;
    }
  }
  const categories = [...votes.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].order - b[1].order)
    .map(([c]) => c)
    .filter((c) => !knownCategories || knownCategories.includes(c))
    .slice(0, MAX_CATEGORIES);
  const city = typeof answers?.city === 'string' ? answers.city.trim() : '';
  return { categories, keywords, formats: format.formats, acceptOnline: format.acceptOnline, city, horizonDays };
}

export function evaluate(answers, options) {
  const { scores, poles, balanced } = scoreAnswers(answers);
  return { type: typeFor(poles), scores, poles, balanced, proposal: proposalFor(answers, options) };
}
