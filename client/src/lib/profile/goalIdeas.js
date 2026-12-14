// Ideen als Starthilfe (Spec 2026-12-14-ziele-level, Abschnitt 7): drei redaktionelle Beispielschritte je Zielart.
// Sie zählen erst, wenn man sie als Schritt übernimmt, und lassen sich danach frei ändern.
export const GOAL_IDEAS = {
  'Praktikum finden': ['Lebenslauf auf den Wunschbereich zuschneiden', 'Drei passende Unternehmen heraussuchen', 'Zwei Bewerbungen abschicken'],
  Werkstudentenstelle: ['Lebenslauf aktualisieren', 'Fünf passende Stellen heraussuchen', 'Zwei Bewerbungen abschicken'],
  Berufseinstieg: ['Zielunternehmen und Rollen recherchieren', 'Lebenslauf und Anschreiben überarbeiten', 'Mit zwei Berufstätigen aus dem Bereich sprechen'],
  'Netzwerk aufbauen': ['Ein Event im Bereich besuchen', 'Drei Gespräche mit neuen Kontakten führen', 'Zwei Kontakte nach dem Event nachfassen'],
  'Fähigkeit lernen': ['Einen Einsteigerkurs auswählen', 'Die erste Einheit durcharbeiten', 'Eine kleine Übung selbst umsetzen'],
  Gründen: ['Die Idee in drei Sätzen aufschreiben', 'Mit drei möglichen Nutzern sprechen', 'Ein Start-up-Event besuchen'],
  Sonstiges: ['Das Ziel in einem Satz aufschreiben', 'Den ersten kleinen Schritt festlegen', 'Einen Zeitpunkt für Schritt eins eintragen'],
};

export const ideasFor = (kind) => GOAL_IDEAS[kind] ?? GOAL_IDEAS.Sonstiges;
