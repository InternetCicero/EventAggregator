// Struktur der App (Konzept docs/specs/2026-12-28-vereinfachung.md): vier Ziele, je eine Frage.
// Für dich = Angebote der Plattform, Gemerkt = meine Vorhaben, Netzwerk = Menschen und gemeinsame Projekte,
// Ich = Profil und Konto. Neues anlegen läuft über das Plus (components/PlusMenu.jsx), nicht über Reiter.

// Reiter im Bereich "Für dich"
export const DISCOVER_TABS = [
  { to: '/fuer-dich', label: 'Für dich' },
  { to: '/', label: 'Events' },
  { to: '/jobs', label: 'Jobs & Praktika' },
  { to: '/materialien', label: 'Materialien' },
];
export const EVENT_TABS = DISCOVER_TABS;
export const JOB_TABS = DISCOVER_TABS;

// Bereich "Gemerkt": Gemerkt für alle, Zugesagt nur mit Konto
export function savedTabs(status) {
  const tabs = [{ to: '/gemerkt', label: 'Gemerkt', badge: 'saved' }];
  if (status === 'user') tabs.push({ to: '/zusagen', label: 'Zugesagt' });
  return tabs;
}

// Bereich "Ich": Profil für alle; mit Konto Statistik und Einstellungen (Sichtbarkeit und Konto), sonst Anmelden
export function profileTabs(status) {
  const tabs = [{ to: '/profil', label: 'Profil' }];
  if (status === 'user') tabs.push({ to: '/statistik', label: 'Statistik' }, { to: '/konto', label: 'Einstellungen', also: ['/sichtbarkeit'] });
  if (status === 'anon') tabs.push({ to: '/anmelden', label: 'Anmelden' });
  return tabs;
}

// Bereich "Netzwerk" (nur mit Konto). Rangliste ist ein eigener Reiter, Empfehlungen folgen in Stufe 3 in die Personenkarten.
export const NETWORK_TABS = [
  { to: '/netzwerk', label: 'Personen' },
  { to: '/netzwerk/projekte', label: 'Projekte' },
  { to: '/netzwerk/rangliste', label: 'Rangliste' },
  { to: '/netzwerk/empfehlungen', label: 'Empfehlungen' },
];

// Zu welchem Hauptbereich gehört eine Seite? (für die Markierung in der Navigation)
export function sectionOf(pathname) {
  if (['/gemerkt', '/merkliste', '/zusagen'].includes(pathname)) return 'gemerkt';
  if (['/profil', '/konto', '/anmelden', '/statistik', '/sichtbarkeit'].includes(pathname)) return 'ich';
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
