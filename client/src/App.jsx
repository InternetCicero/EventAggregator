import { lazy, Suspense, useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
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
import { AuthProvider, useAuth } from './lib/auth';
import Materialien from './pages/Materialien';
import MaterialDetail from './pages/MaterialDetail';
import { browserTracker, isTrackedPath, trackingAllowed } from './lib/stats';
import './App.css';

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

// Zu welchem Hauptbereich gehört eine Seite? (für die Markierung in der Navigation)
function sectionOf(pathname) {
  if (['/', '/fuer-dich', '/fuer-dich/check', '/merkliste', '/einreichen'].includes(pathname)) return 'events';
  if (pathname === '/jobs' || pathname.startsWith('/jobs/')) return 'jobs';
  if (['/profil', '/konto', '/anmelden', '/zusagen', '/statistik'].includes(pathname)) return 'profil';
  return null;
}

function FooterRules() {
  const { status } = useAuth();
  return status === 'anon' || status === 'user' ? <Link to="/nutzungsregeln">Nutzungsregeln</Link> : null;
}

export default function App() {
  useTracking();
  const section = sectionOf(useLocation().pathname);
  const sectionClass = (name) => ({ isActive }) => (isActive || section === name ? 'active' : undefined);
  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header-inner">
          <NavLink to="/" className="brand">
            <img className="brand-logo" src="/logo.png" alt="" width="44" height="44" />
            <span className="brand-word">Student Hub</span>
          </NavLink>
          <nav className="app-nav">
            <NavLink to="/" end className={sectionClass('events')}>
              Events
            </NavLink>
            <NavLink to="/jobs" end className={sectionClass('jobs')}>
              Jobs & Praktika
            </NavLink>
            <NavLink to="/materialien">Materialien</NavLink>
            <NavLink to="/profil" end className={sectionClass('profil')}>
              Profil
            </NavLink>
            <NavLink to="/admin">Admin</NavLink>
          </nav>
        </div>
      </header>

      <main className="app-main">
        <Routes>
          <Route path="/" element={<EventList />} />
          <Route path="/fuer-dich" element={<ForYou />} />
          <Route path="/merkliste" element={<Saved />} />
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
          <Route path="/admin" element={<AdminDashboard />} />
        </Routes>
      </main>

      <SavedToast />

      <footer className="app-footer">
        Events und Stellen aus manuellen Einsendungen und automatisch konfigurierten Quellen, ohne KI.{' '}
        <Link to="/datenschutz">Datenschutz</Link>
        <Link to="/impressum">Impressum</Link>
        <FooterRules />
      </footer>
    </div>
  );
}
