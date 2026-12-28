import { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import EventList from './pages/EventList';
import SubmitEvent from './pages/SubmitEvent';
import AdminDashboard from './pages/AdminDashboard';
import JobList from './pages/JobList';
import JobDetail from './pages/JobDetail';
import SubmitJob from './pages/SubmitJob';
import Saved from './pages/Saved';
import SavedToast from './components/SavedToast';
import ForYou from './pages/ForYou';
import Datenschutz from './pages/Datenschutz';
import Impressum from './pages/Impressum';
import Nutzungsregeln from './pages/Nutzungsregeln';
import Anmelden from './pages/Anmelden';
import Konto from './pages/Konto';
import Profil from './pages/Profil';
import Zusagen from './pages/Zusagen';
import Statistik from './pages/Statistik';
import Sichtbarkeit from './pages/Sichtbarkeit';
import Kontakte from './pages/Kontakte';
import Rangliste from './pages/Rangliste';
import Einladung from './pages/Einladung';
import KontakteImport from './pages/KontakteImport';
import Projekte from './pages/Projekte';
import ProjektDetail from './pages/ProjektDetail';
import Empfehlungen from './pages/Empfehlungen';
import MitgliedProfil from './pages/MitgliedProfil';
import Anleitung from './pages/Anleitung';
import NavIcon from './components/NavIcons';
import PlusMenu from './components/PlusMenu';
import VisibilityPrompt from './components/VisibilityPrompt';
import ProfileSync from './components/ProfileSync';
import { AuthProvider, useAuth } from './lib/auth';
import { useSavedCount } from './lib/useSaved';
import Materialien from './pages/Materialien';
import MaterialDetail from './pages/MaterialDetail';
import { browserTracker, isTrackedPath, trackingAllowed } from './lib/stats';
import { sectionOf } from './lib/sections';
import './App.css';
import './shell.css';

// Der Check lädt erst beim Öffnen
const Check = lazy(() => import('./pages/Check'));

// Besucherstatistik: Aufruf und Verweildauer, ohne Cookies (siehe Datenschutzerklärung)
function useTracking() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!trackingAllowed(navigator) || !isTrackedPath(pathname)) return undefined;
    const tracker = browserTracker();
    const onVisibility = () => (document.visibilityState === 'hidden' ? tracker.hidden() : tracker.visible());
    tracker.view(pathname);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', tracker.hidden);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', tracker.hidden);
      tracker.stop();
    };
  }, [pathname]);
}

// Netzwerk gibt es nur mit Konto (Vision: Kern trägt allein, Netzwerk obendrauf)
function NetworkLink({ sectionClass }) {
  const { status, user } = useAuth();
  if (status !== 'user') return null;
  const open = user?.network?.incoming ?? 0;
  return (
    <NavLink to="/netzwerk" end className={sectionClass('netzwerk')}>
      <NavIcon name="netzwerk" />
      <span className="nav-label">Netzwerk</span>
      {open > 0 && <span className="nav-dot" role="img" aria-label={`, ${open} offene ${open === 1 ? 'Anfrage' : 'Anfragen'}`} />}
    </NavLink>
  );
}

function FooterRules() {
  const { status } = useAuth();
  return status === 'anon' || status === 'user' ? <Link to="/nutzungsregeln">Nutzungsregeln</Link> : null;
}

function Brand({ className }) {
  return (
    <NavLink to="/" className={`brand ${className}`}>
      <img className="brand-logo" src="/logo.png" alt="" width="44" height="44" />
      <span className="brand-word">Student Hub</span>
    </NavLink>
  );
}

function HelpLink() {
  const { status } = useAuth();
  if (status !== 'user') return null;
  return (
    <Link to="/netzwerk/anleitung" className="top-icon" aria-label="Hilfe zum Netzwerk" title="Hilfe zum Netzwerk">
      <NavIcon name="hilfe" size={22} />
    </Link>
  );
}

export default function App() {
  useTracking();
  const section = sectionOf(useLocation().pathname);
  const saved = useSavedCount();
  const sectionClass = (name) => ({ isActive }) => (isActive || section === name ? 'active' : undefined);
  return (
    <div className="app">
      <aside className="app-side">
        <Brand className="brand-side" />
        <nav className="app-nav" aria-label="Hauptmenü">
          <NavLink to="/fuer-dich" className={sectionClass('entdecken')}>
            <NavIcon name="fuerDich" />
            <span className="nav-label">Für dich</span>
          </NavLink>
          <NavLink to="/gemerkt" end className={sectionClass('gemerkt')}>
            <NavIcon name="gemerkt" />
            <span className="nav-label">Gemerkt</span>
            {saved > 0 && <span className="tab-count" aria-label={`, ${saved} gemerkt`}>{saved}</span>}
          </NavLink>
          <NetworkLink sectionClass={sectionClass} />
          <NavLink to="/profil" end className={sectionClass('ich')}>
            <NavIcon name="ich" />
            <span className="nav-label">Ich</span>
          </NavLink>
        </nav>
      </aside>

      <div className="app-col">
        <header className="app-top glass-bar">
          <Brand className="brand-top" />
          <div className="app-top-actions">
            <HelpLink />
            <PlusMenu />
          </div>
        </header>

      <main className="app-main">
        <ProfileSync />
        <VisibilityPrompt />
        <Routes>
          <Route path="/" element={<EventList />} />
          <Route path="/entdecken" element={<Navigate to="/fuer-dich" replace />} />
          <Route path="/fuer-dich" element={<ForYou />} />
          <Route path="/gemerkt" element={<Saved />} />
          <Route path="/merkliste" element={<Navigate to="/gemerkt" replace />} />
          <Route path="/fuer-dich/check" element={<Suspense fallback={<p className="hint">Lädt …</p>}><Check /></Suspense>} />
          <Route path="/einreichen" element={<SubmitEvent />} />
          <Route path="/jobs" element={<JobList />} />
          <Route path="/jobs/einreichen" element={<SubmitJob />} />
          <Route path="/jobs/:id" element={<JobDetail />} />
          <Route path="/materialien" element={<Materialien />} />
          <Route path="/materialien/:id" element={<MaterialDetail />} />
          <Route path="/datenschutz" element={<Datenschutz />} />
          <Route path="/impressum" element={<Impressum />} />
          <Route path="/nutzungsregeln" element={<Nutzungsregeln />} />
          <Route path="/anmelden" element={<Anmelden />} />
          <Route path="/konto" element={<Konto />} />
          <Route path="/profil" element={<Profil />} />
          <Route path="/zusagen" element={<Zusagen />} />
          <Route path="/statistik" element={<Statistik />} />
          <Route path="/ressourcen" element={<Navigate to="/materialien" replace />} />
          <Route path="/sichtbarkeit" element={<Sichtbarkeit />} />
          <Route path="/netzwerk" element={<Kontakte />} />
          <Route path="/netzwerk/rangliste" element={<Rangliste />} />
          <Route path="/netzwerk/einladung/:token" element={<Einladung />} />
          <Route path="/netzwerk/import" element={<KontakteImport />} />
          <Route path="/netzwerk/projekte" element={<Projekte />} />
          <Route path="/netzwerk/projekte/:id" element={<ProjektDetail />} />
          <Route path="/netzwerk/empfehlungen" element={<Empfehlungen />} />
          <Route path="/netzwerk/profil/:publicId" element={<MitgliedProfil />} />
          <Route path="/netzwerk/anleitung" element={<Anleitung />} />
          <Route path="/admin" element={<AdminDashboard />} />
        </Routes>
      </main>

      <SavedToast />

      <footer className="app-footer">
        Events und Stellen aus manuellen Einsendungen und automatisch konfigurierten Quellen, ohne KI.{' '}
        <Link to="/datenschutz">Datenschutz</Link>
        <Link to="/impressum">Impressum</Link>
        <Link to="/admin">Admin</Link>
        <FooterRules />
      </footer>
      </div>
    </div>
  );
}
