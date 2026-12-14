// Reiter der Bereiche Entdecken und Ich (siehe SectionTabs). Netzwerk bekommt seine Reiter mit den Stufen E bis G.
export const DISCOVER_TABS = [
  { to: '/entdecken', label: 'Feed' },
  { to: '/', label: 'Events' },
  { to: '/jobs', label: 'Jobs & Praktika' },
  { to: '/fuer-dich', label: 'Für dich' },
  { to: '/materialien', label: 'Materialien' },
  { to: '/einreichen', label: 'Event hinzufügen' },
  { to: '/jobs/einreichen', label: 'Stelle einreichen' },
];
export const EVENT_TABS = DISCOVER_TABS;
export const JOB_TABS = DISCOVER_TABS;

// Bereich "Ich": Profil und Merkliste für alle, dazu Zusagen, Statistik, Konto (angemeldet) oder Anmelden (Konten an, nicht angemeldet)
export function profileTabs(status) {
  const tabs = [{ to: '/profil', label: 'Profil' }, { to: '/merkliste', label: 'Merkliste', badge: 'saved' }];
  if (status === 'user') tabs.push({ to: '/zusagen', label: 'Zusagen' }, { to: '/statistik', label: 'Statistik' }, { to: '/ressourcen', label: 'Ressourcen' }, { to: '/sichtbarkeit', label: 'Sichtbarkeit' }, { to: '/konto', label: 'Konto' });
  if (status === 'anon') tabs.push({ to: '/anmelden', label: 'Anmelden' });
  return tabs;
}

// Bereich "Netzwerk" (nur mit Konto): Kontakte und Rangliste, Projekte und Empfehlungen (Stufe G)
export const NETWORK_TABS = [
  { to: '/netzwerk', label: 'Kontakte' },
  { to: '/netzwerk/projekte', label: 'Projekte' },
  { to: '/netzwerk/empfehlungen', label: 'Empfehlungen' },
  { to: '/netzwerk/rangliste', label: 'Rangliste' },
];

// Zu welchem Hauptbereich gehört eine Seite? (für die Markierung in der Navigation)
export function sectionOf(pathname) {
  if (['/profil', '/konto', '/anmelden', '/zusagen', '/statistik', '/sichtbarkeit', '/ressourcen', '/merkliste'].includes(pathname)) return 'ich';
  if (pathname === '/netzwerk' || pathname.startsWith('/netzwerk/')) return 'netzwerk';
  if (
    ['/', '/entdecken', '/fuer-dich', '/fuer-dich/check', '/einreichen', '/materialien'].includes(pathname) ||
    pathname === '/jobs' ||
    pathname.startsWith('/jobs/') ||
    pathname.startsWith('/materialien/')
  )
    return 'entdecken';
  return null;
}
