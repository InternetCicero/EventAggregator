// Die 8 Arbeitsstil-Typen (Spec 2026-12-07-arbeitsstil-check). Formuliert als Vorlieben für Events,
// nicht als Eigenschaften der Person: kein Psychotest, keine Diagnose.

export const POLES = {
  rahmen: ['struktur', 'offen'],
  austausch: ['lernen', 'netzwerken'],
  tempo: ['ruhig', 'intensiv'],
};

export const TYPES = [
  {
    id: 'dealmaker',
    name: 'Dealmaker',
    poles: ['struktur', 'netzwerken', 'intensiv'],
    tagline: 'Karrieretag-Modus an: Visitenkarten raus, Kontakte im Sprint.',
    text: 'Du magst Events mit klarem Rahmen und viel Bewegung: Messen, Karrieretage, Konferenzen. Du knüpfst gern viele Kontakte in kurzer Zeit und gehst mit einem Plan hinein.',
  },
  {
    id: 'netzwerker',
    name: 'Netzwerker',
    poles: ['struktur', 'netzwerken', 'ruhig'],
    tagline: 'Gute Gespräche statt Gedränge: Beziehungen mit Plan.',
    text: 'Du magst geordnete Events, bei denen Zeit für echte Gespräche bleibt: kleine Runden, Abendformate, Firmenabende. Wenige gute Kontakte sind dir mehr wert als viele flüchtige.',
  },
  {
    id: 'case-junkie',
    name: 'Case-Junkie',
    poles: ['struktur', 'lernen', 'intensiv'],
    tagline: 'Je härter der Case, desto besser.',
    text: 'Du magst Workshops, Case Studies und Probe-Interviews mit klarer Aufgabe und Tempo. Üben und Feedback holen reizt dich mehr als nur zuhören.',
  },
  {
    id: 'strategie-nerd',
    name: 'Strategie-Nerd',
    poles: ['struktur', 'lernen', 'ruhig'],
    tagline: 'Du magst Tiefe: Vorträge und Fachabende.',
    text: 'Du magst Vorträge, Fachabende und Einblicke in Branchen von allen Seiten. Du hörst gern genau zu, ordnest ein und stellst am Ende die gute Frage.',
  },
  {
    id: 'pitch-pirat',
    name: 'Pitch-Pirat',
    poles: ['offen', 'netzwerken', 'intensiv'],
    tagline: 'Demo Days und Pitch Nights: dort, wo gerade etwas entsteht.',
    text: 'Du magst Gründerszene, Pitch Nights und schnelle Formate, bei denen Ideen und Leute aufeinandertreffen. Ein Programm ohne festen Ablauf stört dich nicht, es gehört dazu.',
  },
  {
    id: 'kaffee-connector',
    name: 'Kaffee-Connector',
    poles: ['offen', 'netzwerken', 'ruhig'],
    tagline: 'Gute Kontakte entstehen in kleinen Runden und beim Afterwork.',
    text: 'Du magst lockere Formate: Afterwork, Stammtische, kleine Runden in der Gründer- und Startup-Welt. Die besten Gespräche entstehen für dich zwischen den Programmpunkten.',
  },
  {
    id: 'techie',
    name: 'Techie',
    poles: ['offen', 'lernen', 'intensiv'],
    tagline: 'Hackathons und Coding-Nächte: erst bauen, dann reden.',
    text: 'Du magst Hackathons, Buildathons und Workshops, in denen am Ende etwas Funktionierendes steht. Intensive Tage mit einem Team sind für dich Energie, nicht Aufwand.',
  },
  {
    id: 'tueftler',
    name: 'Tüftler',
    poles: ['offen', 'lernen', 'ruhig'],
    tagline: 'Du probierst gern aus und findest, was andere übersehen.',
    text: 'Du magst Formate mit Raum zum Ausprobieren: kleine Workshops, Fachvorträge, offene Treffen. Du liest dich ein, probierst aus und kommst oft auf Ecken, die andere übersehen.',
  },
];

export { TYPE_IDS } from './typeIds.js';

export function typeFor(poles) {
  return TYPES.find((t) => t.poles.join('|') === poles.join('|')) || null;
}

export function typeById(id) {
  return TYPES.find((t) => t.id === id) || null;
}
