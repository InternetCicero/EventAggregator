// Reiter der Bereiche Events, Jobs und Profil (siehe SectionTabs)
export const EVENT_TABS = [
  { to: '/', label: 'Alle Events' },
  { to: '/fuer-dich', label: 'Für dich' },
  { to: '/merkliste', label: 'Merkliste', badge: 'saved' },
  { to: '/einreichen', label: 'Event hinzufügen' },
];

export const JOB_TABS = [
  { to: '/jobs', label: 'Alle Stellen' },
  { to: '/jobs/einreichen', label: 'Stelle einreichen' },
];

// Bereich "Profil": Profil für alle, dazu Konto (angemeldet) oder Anmelden (Konten an, nicht angemeldet)
export function profileTabs(status) {
  const tabs = [{ to: '/profil', label: 'Profil' }];
  if (status === 'user') tabs.push({ to: '/zusagen', label: 'Zusagen' }, { to: '/statistik', label: 'Statistik' }, { to: '/konto', label: 'Konto' });
  if (status === 'anon') tabs.push({ to: '/anmelden', label: 'Anmelden' });
  return tabs;
}
