// Fortschritt je Ziel (Spec 2026-12-14-ziele-level, Abschnitt 6): Anteil der selbst abgehakten Schritte.
// Reine Rechnung, nichts wird gespeichert. Profilangaben allein zählen nicht als Fortschritt.
export const STAGES = ['Deckblatt-Autor', 'Folienschmied', 'Storyline-Stratege', 'Dirigent der Decks'];
export const MIN_STEPS_FOR_TOP = 3; // ein einzelner Schritt ergibt noch keinen "Dirigenten"

export function goalProgress(goal) {
  const steps = (Array.isArray(goal?.steps) ? goal.steps : []).filter((s) => s && typeof s.text === 'string' && s.text);
  const total = steps.length;
  const done = steps.filter((s) => s.done === true).length;
  const nextIndex = steps.findIndex((s) => s.done !== true);
  const next = nextIndex === -1 ? null : { index: nextIndex, text: steps[nextIndex].text };
  let stage = null;
  if (total > 0) {
    if (done === 0) stage = 1;
    else if (done < total) stage = done / total < 0.5 ? 2 : 3;
    else stage = total >= MIN_STEPS_FOR_TOP ? 4 : 3;
  }
  return { total, done, stage, stageName: stage ? STAGES[stage - 1] : null, segments: 4, next };
}

export function goalsProgress(profile) {
  return (Array.isArray(profile?.goals) ? profile.goals : []).map((goal) => ({ goal, ...goalProgress(goal) }));
}
