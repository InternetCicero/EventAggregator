// Kurze Zusammenfassungen für die zugeklappten Karten auf /profil und der Fortschritt.
// Reine Funktionen, damit sie ohne Oberfläche testbar sind.

const more = (list, shown = 3) => (list.length > shown ? `${list.slice(0, shown).join(', ')} +${list.length - shown}` : list.join(', '));

export function summarizeInterests(draft) {
  const all = [...draft.categories, ...draft.keywords];
  return all.length ? more(all) : '';
}

export function summarizeWhere(draft) {
  const cities = [draft.cities.primary, draft.cities.secondary].filter(Boolean).join(' / ');
  const parts = [cities, draft.acceptOnline ? 'online okay' : '', `${draft.horizonDays} Tage`].filter(Boolean);
  return cities ? parts.join(' · ') : '';
}

const LABEL = {
  study: (i) => [i.degree, i.subject || i.university].filter(Boolean).join(' '),
  experience: (i) => [i.role, i.organization].filter(Boolean).join(', '),
  skills: (i) => i.name,
  languages: (i) => i.name,
  goals: (i) => (i.field ? `${i.kind}: ${i.field}` : i.kind),
};

export function summarizeList(field, items) {
  const labels = (items ?? []).map(LABEL[field]).filter(Boolean);
  if (!labels.length) return '';
  return field === 'skills' || field === 'languages' ? more(labels) : more(labels, 1);
}

// Welche Bereiche sind ausgefüllt? styleDone: Arbeitsstil-Check gemacht.
export function completion(draft, styleDone) {
  const flags = [
    draft.categories.length > 0 || draft.keywords.length > 0,
    Boolean(draft.cities.primary || draft.cities.secondary),
    draft.study.length > 0,
    draft.experience.length > 0,
    draft.skills.length > 0,
    draft.languages.length > 0,
    draft.goals.length > 0,
    Boolean(styleDone),
  ];
  return { done: flags.filter(Boolean).length, total: flags.length };
}
