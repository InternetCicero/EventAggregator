import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import NavIcon from './NavIcons';
import { useAuth } from '../lib/auth';

// Ein Plus für alles Neue (ersetzt die Reiter „Event hinzufügen“ und „Stelle einreichen“)
export default function PlusMenu() {
  const { status } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const root = useRef(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => root.current && !root.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const items = [
    { to: '/einreichen', label: 'Event hinzufügen' },
    { to: '/jobs/einreichen', label: 'Stelle einreichen' },
  ];
  if (status === 'user') items.push({ to: '/netzwerk/projekte', label: 'Projekt anlegen' }, { to: '/netzwerk', label: 'Kontakt hinzufügen' });

  return (
    <div className="plus-menu" ref={root}>
      <button type="button" className="plus-btn" aria-label="Neu hinzufügen" title="Neu hinzufügen" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <NavIcon name="plus" size={22} />
      </button>
      {open && (
        <div className="plus-pop glass" role="menu" aria-label="Neu hinzufügen">
          {items.map((i) => (
            <Link key={i.to} to={i.to} role="menuitem">
              {i.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
