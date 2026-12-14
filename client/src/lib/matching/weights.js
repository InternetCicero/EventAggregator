// Gewichte und Schwellen der Event-Empfehlungen (Spec 2026-11-07-fuer-dich, 6.3).
// Alle Stellschrauben an einem Ort, damit sie sich leicht nachjustieren lassen.
export const WEIGHTS = {
  category: 40,
  keyword: 25,
  profile: 20, // Fähigkeiten, Ziel-Bereiche, Studienfach (nur wenn das Profil sie enthält)
  location: 20,
  format: 10,
  time: 5,
  linkedStep: 15, // Event ist mit einem offenen Schritt eines Ziels verknüpft
};

export const HIT = {
  keywordStrong: 1, // Treffer in Tag oder Titel
  keywordWeak: 0.6, // Treffer nur in der Beschreibung
  synonym: 0.85, // Treffer über ein Synonym statt über das Wort selbst
  primaryCity: 1,
  secondaryCity: 0.7,
  online: 0.8,
  unknownFormat: 0.5,
};

export const THRESHOLDS = { top: 60, maybe: 30 };

// Abzug pro bereits einsortiertem Event derselben Quelle (nur für die Reihenfolge)
export const DIVERSITY_FACTOR = 0.9;

export const MAX_REASONS = 3;

// Gewichte der Job-Passung (Spec 2026-12-14-job-passung). Die Erfahrung aus Konto-Daten ist nur ein gedeckelter Aufschlag.
export const JOB_WEIGHTS = {
  type: 30, // Stellenart passt zu einem Ziel
  profile: 25, // Fähigkeiten, Studienfach, Ziel-Bereiche, Erfahrung in Titel und Beschreibung
  keyword: 15,
  location: 20,
  workMode: 10,
  degree: 15,
  language: 10,
  experienceBonus: 10, // höchstens so viele Punkte zusätzlich
};
