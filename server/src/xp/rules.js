// XP-Werte und Level (Spec 2026-12-14-teilnahme-xp). Alles hier ist Tabelle, nichts wird vom Client geliefert.
const XP = {
  attend: 10, // "war dabei", eigene Angabe
  attend_proof: 5, // Aufschlag mit Textnachweis (zusammen 15)
  attend_confirmed: 10, // Aufschlag, wenn ein Mitteilnehmer die Teilnahme bestätigt (Stufe E)
  confirm_given: 2, // fremde Teilnahme bestätigt (Stufe E)
  connection: 5, // Vernetzen bestätigt (Stufe F)
  intro_made: 2, // zwei Kontakte vorgestellt und beide haben angenommen (Stufe J6)
  invite_joined: 5, // eingeladene Person hat ihr Konto aktiviert (Stufe J8, höchstens 5 Einladungen je Mitglied)
  project_joined: 5, // Zusage im Projekt angenommen (Stufe G)
  project_done: 30, // Projekt beidseitig abgeschlossen (Stufe G)
  project_owner_bonus: 5, // je bestätigtem Mitglied, höchstens 4 (Stufe G)
  recommendation_received: 10,
  recommendation_given: 2,
};

const LEVEL_THRESHOLDS = [0, 25, 75, 150, 250, 400, 600, 900, 1300, 1800];
const LEVEL_STEP_AFTER = 600;

const thresholdOf = (level) => (level <= LEVEL_THRESHOLDS.length ? LEVEL_THRESHOLDS[level - 1] : LEVEL_THRESHOLDS.at(-1) + (level - LEVEL_THRESHOLDS.length) * LEVEL_STEP_AFTER);

// Level aus den gesamten verdienten XP; sinkt nie, weil XP nur wachsen
function levelFor(total) {
  const xp = Math.max(0, Math.floor(Number(total) || 0));
  let level = 1;
  while (thresholdOf(level + 1) <= xp) level += 1;
  const from = thresholdOf(level);
  const to = thresholdOf(level + 1);
  return { level, xp, from, to, intoLevel: xp - from, span: to - from };
}

module.exports = { XP, LEVEL_THRESHOLDS, levelFor, thresholdOf };
