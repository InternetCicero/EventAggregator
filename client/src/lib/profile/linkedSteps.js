// Verknüpfung Schritt <-> Event (Spec 2026-12-14-teilnahme-xp): "war dabei" hakt verknüpfte Schritte ab.
// Reine Funktionen; das Profil wird nicht verändert, sondern kopiert.
export function tickLinkedSteps(profile, eventId) {
  let changed = 0;
  const goals = (profile?.goals ?? []).map((g) => {
    if (!Array.isArray(g.steps)) return g;
    return {
      ...g,
      steps: g.steps.map((s) => {
        if (s.eventId === eventId && s.done !== true) {
          changed += 1;
          return { ...s, done: true };
        }
        return s;
      }),
    };
  });
  return { profile: changed ? { ...profile, goals } : profile, changed };
}

// Schritt mit einem Event verknüpfen oder (eventId = null) lösen
export function linkStep(goal, index, eventId) {
  const steps = (goal.steps ?? []).map((s, i) => {
    if (i !== index) return s;
    const { eventId: _old, ...rest } = s;
    return eventId ? { ...rest, eventId } : rest;
  });
  return { ...goal, steps };
}
