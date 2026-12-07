// Die 9 Fragen des Arbeitsstil-Checks (Spec 2026-12-07-arbeitsstil-check).
// Jede Antwort bringt Punkte auf höchstens drei Achsen und schlägt Kategorien, Schlagwörter, Format,
// Stadt oder Horizont für das Profil vor. Alles feste Tabellen: gleiche Antworten ergeben immer dasselbe Ergebnis.
//
// Achsen (Vorzeichen):  rahmen    - Struktur   ... + offen/Gründerszene
//                       austausch - Lernen     ... + Netzwerken
//                       tempo     - ruhig      ... + intensiv

export const AXIS_KEYS = ['rahmen', 'austausch', 'tempo'];

export const AXES = {
  rahmen: { low: 'Klare Struktur', high: 'Offen & gründernah' },
  austausch: { low: 'Lernen', high: 'Netzwerken' },
  tempo: { low: 'Ruhig', high: 'Intensiv' },
};

export const HORIZONS = [30, 60, 90];

export const QUESTIONS = [
  {
    id: 'group',
    title: 'Wie viele Leute sind dir bei einem Event am liebsten?',
    type: 'single',
    options: [
      { id: 'small', label: 'Kleine Runde', hint: 'bis etwa 15 Leute, echte Gespräche', points: { austausch: 1, tempo: -1 }, categories: ['Networking'] },
      { id: 'mid', label: 'Mittelgroß', hint: 'bis etwa 80 Leute', points: {}, categories: [] },
      { id: 'big', label: 'Große Konferenz', hint: 'Hunderte Leute, viel los', points: { rahmen: -1, tempo: 1 }, categories: ['Messen & Karrieretage'] },
    ],
  },
  {
    id: 'mode',
    title: 'Du darfst dir eins aussuchen.',
    type: 'single',
    options: [
      { id: 'workshop', label: 'Workshop zum Mitmachen', points: { austausch: -1, tempo: 1 }, categories: ['Workshop & Case Study'] },
      { id: 'talk', label: 'Vortrag zum Zuhören', points: { austausch: -1, tempo: -1 }, categories: ['Bildung & Vortrag'] },
      { id: 'afterwork', label: 'Afterwork zum Quatschen', points: { austausch: 2, rahmen: 1 }, categories: ['Networking'] },
    ],
  },
  {
    id: 'pace',
    title: 'Wie intensiv darf es sein?',
    type: 'single',
    options: [
      { id: 'hack', label: '24-Stunden-Hackathon', points: { tempo: 2, rahmen: 1, austausch: -1 }, categories: ['Hackathon'] },
      { id: 'half', label: 'Ein halber Tag', points: { tempo: 1 }, categories: [] },
      { id: 'evening', label: 'Ein entspannter Abend', points: { tempo: -2 }, categories: [] },
    ],
  },
  {
    id: 'frame',
    title: 'Wo fühlst du dich eher zu Hause?',
    type: 'single',
    options: [
      { id: 'corporate', label: 'Karrieretag im Konzern', points: { rahmen: -2 }, categories: ['Messen & Karrieretage', 'Corporate & Industry'] },
      { id: 'startup', label: 'Gründerszene', points: { rahmen: 2 }, categories: ['Start-up & Venture Capital'] },
      { id: 'both', label: 'Beides reizt mich', points: {}, categories: [] },
    ],
  },
  {
    id: 'branches',
    title: 'Welche Branchen interessieren dich?',
    hint: 'Mehrere sind möglich, du kannst auch keine wählen.',
    type: 'multi',
    options: [
      { id: 'consulting', label: 'Beratung', points: {}, categories: ['Consulting'] },
      { id: 'banking', label: 'Banking & Finance', points: { rahmen: -1 }, categories: ['Banking & Finance'] },
      { id: 'startups', label: 'Start-ups & Venture Capital', points: { rahmen: 1 }, categories: ['Start-up & Venture Capital'] },
      { id: 'industry', label: 'Industrie & Konzerne', points: { rahmen: -1 }, categories: ['Corporate & Industry'] },
      { id: 'legal', label: 'Legal', points: { rahmen: -1 }, categories: ['Legal'] },
    ],
  },
  {
    id: 'goal',
    title: 'Was willst du in den nächsten Monaten?',
    type: 'single',
    options: [
      { id: 'branche', label: 'Eine Branche kennenlernen', points: { austausch: -1 }, categories: ['Messen & Karrieretage', 'Bildung & Vortrag'] },
      { id: 'kontakte', label: 'Kontakte aufbauen', points: { austausch: 2 }, categories: ['Networking'] },
      { id: 'lernen', label: 'Etwas Neues lernen', points: { austausch: -2 }, categories: ['Workshop & Case Study', 'Bildung & Vortrag'] },
      { id: 'praktikum', label: 'Ein Praktikum finden', points: { austausch: 1, rahmen: -1 }, categories: ['Messen & Karrieretage', 'Networking'], keywords: ['praktikum'] },
    ],
  },
  {
    id: 'format',
    title: 'Online oder vor Ort?',
    type: 'single',
    options: [
      { id: 'onsite', label: 'Lieber vor Ort', points: {}, formats: ['onsite'], acceptOnline: false },
      { id: 'online', label: 'Gern online', points: {}, formats: ['online'], acceptOnline: true },
      { id: 'any', label: 'Egal', points: {}, formats: [], acceptOnline: true },
    ],
  },
  {
    id: 'city',
    title: 'In welcher Stadt bist du meistens?',
    hint: 'Das ist optional. Mit "Überall" bekommst du Events aus allen Städten.',
    type: 'city',
    options: [],
  },
  {
    id: 'horizon',
    title: 'Wie weit planst du voraus?',
    type: 'single',
    options: [
      { id: '30', label: 'Die nächsten 30 Tage', points: {}, horizon: 30 },
      { id: '60', label: 'Die nächsten 60 Tage', points: {}, horizon: 60 },
      { id: '90', label: 'Die nächsten 90 Tage', points: {}, horizon: 90 },
    ],
  },
];

// Städte, die als Schnellauswahl erscheinen; der Name ist so gewählt, dass die Ortserkennung
// des Profils (Schreibweisen, "Munich" usw.) Events dort findet.
export const QUICK_CITIES = ['München', 'Berlin', 'Frankfurt', 'Hamburg', 'Köln', 'Düsseldorf', 'Stuttgart', 'Wien', 'Zürich'];

export function questionById(id) {
  return QUESTIONS.find((q) => q.id === id);
}

// Maximaler Betrag, den eine Achse erreichen kann (für die Balkenanzeige)
export function axisRange(axis) {
  let max = 0;
  let min = 0;
  for (const q of QUESTIONS) {
    const values = q.options.map((o) => o.points?.[axis] || 0);
    if (q.type === 'multi') {
      max += values.filter((v) => v > 0).reduce((a, b) => a + b, 0);
      min += values.filter((v) => v < 0).reduce((a, b) => a + b, 0);
    } else if (values.length) {
      max += Math.max(0, ...values);
      min += Math.min(0, ...values);
    }
  }
  return { min, max };
}
