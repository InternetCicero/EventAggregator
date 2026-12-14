// Stand je Ziel (Spec 2026-12-14-ziele-level): aus gespeicherten Profilangaben und der Merkliste wird abgeleitet,
// welche Bausteine zu einem Ziel schon da sind und was der nächste Schritt ist. Reine Rechnung, nichts wird gespeichert.
// Die Bausteine stehen als Daten in BLOCKS; Änderungen am Modell brauchen keine Änderung der Rechenlogik.
import { fold, matchTerm } from '../matching/normalize.js';

export const STAGES = ['Deckblatt-Autor', 'Folienschmied', 'Storyline-Stratege', 'Dirigent der Decks'];
const GOOD_LANGUAGE = ['B2', 'C1', 'C2', 'Muttersprache'];
const MAX_SAVED_CHECKED = 200;

const hasField = (goal) => Boolean(goal.field);
const inField = (goal, text) => hasField(goal) && Boolean(text) && matchTerm(String(text), goal.field) !== null;
const skillsInField = (goal, p) => (p.skills ?? []).filter((s) => inField(goal, s.name));
const stationInField = (goal, p) =>
  (p.experience ?? []).some((e) => inField(goal, [e.role, e.organization, ...(e.keywords ?? [])].join(' ')));
const savedText = (e) => `${e?.title ?? ''} ${e?.category ?? ''}`;
const savedInField = (goal, saved) => saved.slice(0, MAX_SAVED_CHECKED).filter((e) => inField(goal, savedText(e)));
const savedCategory = (saved, word) => saved.slice(0, MAX_SAVED_CHECKED).some((e) => fold(e?.category ?? '').includes(word));

// Ein Baustein: id, label (Haken-Liste), next (Handlungsaufforderung), to (Karte oder 'events'), check
const B = {
  field: { id: 'field', label: 'Bereich gewählt', next: 'Bereich festlegen', to: 'goals', check: ({ goal }) => hasField(goal) },
  study: { id: 'study', label: 'Studium angegeben', next: 'Studium hinzufügen', to: 'study', check: ({ p }) => (p.study ?? []).length > 0 },
  station: { id: 'station', label: 'Station im Bereich', next: 'Station im Bereich hinzufügen', to: 'experience', check: ({ goal, p }) => stationInField(goal, p) },
  anyStation: { id: 'anyStation', label: 'Erfahrung angegeben', next: 'Station hinzufügen', to: 'experience', check: ({ p }) => (p.experience ?? []).length > 0 },
  skills1: { id: 'skills1', label: 'Fähigkeit im Bereich', next: 'Fähigkeit hinzufügen', to: 'skills', check: ({ goal, p }) => skillsInField(goal, p).length >= 1 },
  skills2: { id: 'skills2', label: 'Zwei Fähigkeiten im Bereich', next: 'Weitere Fähigkeit hinzufügen', to: 'skills', check: ({ goal, p }) => skillsInField(goal, p).length >= 2 },
  skills3: { id: 'skills3', label: 'Drei Fähigkeiten im Bereich', next: 'Weitere Fähigkeit hinzufügen', to: 'skills', check: ({ goal, p }) => skillsInField(goal, p).length >= 3 },
  anySkill: { id: 'anySkill', label: 'Fähigkeit angegeben', next: 'Fähigkeit hinzufügen', to: 'skills', check: ({ p }) => (p.skills ?? []).length > 0 },
  skillLevel: { id: 'skillLevel', label: 'Fähigkeit mit Niveau', next: 'Niveau einer Fähigkeit angeben', to: 'skills', check: ({ p }) => (p.skills ?? []).some((s) => s.level) },
  language: { id: 'language', label: 'Sprache auf B2 oder höher', next: 'Sprache mit Niveau hinzufügen', to: 'languages', check: ({ p }) => (p.languages ?? []).some((l) => GOOD_LANGUAGE.includes(l.level)) },
  community: { id: 'community', label: 'Ehrenamt oder Projekt', next: 'Ehrenamt oder Projekt hinzufügen', to: 'experience', check: ({ p }) => (p.experience ?? []).some((e) => e.kind === 'Ehrenamt' || e.kind === 'Projekt') },
  event1: { id: 'event1', label: 'Event im Bereich vorgemerkt', next: 'Passendes Event vormerken', to: 'events', check: ({ goal, saved }) => savedInField(goal, saved).length >= 1 },
  event3: { id: 'event3', label: 'Drei Events vorgemerkt', next: 'Weitere Events vormerken', to: 'events', check: ({ saved }) => saved.length >= 3 },
  startupEvent: { id: 'startupEvent', label: 'Start-up-Event vorgemerkt', next: 'Start-up-Event vormerken', to: 'events', check: ({ saved }) => savedCategory(saved, 'start up') },
  learnEvent: { id: 'learnEvent', label: 'Workshop oder Vortrag vorgemerkt', next: 'Workshop oder Vortrag vormerken', to: 'events', check: ({ saved }) => savedCategory(saved, 'workshop') || savedCategory(saved, 'bildung') },
};

const INTERNSHIP = [B.field, B.study, B.station, B.skills2, B.event1];

// Zwei Bausteine für alle (Bereich, Studium), drei je Zielart (Spec Abschnitt 5)
export const BLOCKS = {
  'Praktikum finden': INTERNSHIP,
  Werkstudentenstelle: INTERNSHIP,
  Berufseinstieg: [B.field, B.study, B.station, B.skills3, B.language],
  'Netzwerk aufbauen': [B.field, B.study, B.event1, B.event3, B.community],
  'Fähigkeit lernen': [B.field, B.study, B.skills1, B.skillLevel, B.learnEvent],
  Gründen: [B.field, B.study, B.community, B.startupEvent, B.skills2],
  Sonstiges: [B.field, B.study, B.anySkill, B.anyStation, B.event1],
};

function stageOf(done, total, fieldMet) {
  if (!total || done === 0) return 1;
  let stage = done === total ? 4 : done / total <= 0.4 ? 2 : 3;
  if (!fieldMet) stage = Math.min(stage, 2); // ohne Bereich bleibt der Stand vorläufig
  return stage;
}

// Stand eines Ziels. profile: Profil v2; saved: Liste gemerkter Events (Auszüge). Gibt nie einen Fehler zurück.
export function goalStand(goal, profile, saved = []) {
  const blocks = BLOCKS[goal?.kind] ?? BLOCKS.Sonstiges;
  const ctx = { goal: goal ?? {}, p: profile ?? {}, saved: Array.isArray(saved) ? saved : [] };
  const items = blocks.map((b) => ({ id: b.id, label: b.label, met: Boolean(b.check(ctx)) }));
  const done = items.filter((i) => i.met).length;
  const stage = stageOf(done, items.length, items[0].met);
  const open = blocks.find((b, i) => !items[i].met);
  return {
    stage,
    stageName: STAGES[stage - 1],
    segments: 4,
    done,
    total: items.length,
    blocks: items,
    next: open ? { id: open.id, label: open.next, to: open.to } : null,
  };
}

export function goalStands(profile, saved = []) {
  return (profile?.goals ?? []).map((goal) => ({ goal, ...goalStand(goal, profile, saved) }));
}
