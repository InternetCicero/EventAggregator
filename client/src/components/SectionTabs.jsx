import { NavLink } from 'react-router-dom';
import { useSavedCount } from '../lib/useSaved';

// Reiterleiste innerhalb eines Bereichs (z. B. Events: Alle · Für dich · Merkliste · Hinzufügen)
export default function SectionTabs({ tabs, label }) {
  const saved = useSavedCount();
  return (
    <nav className="section-tabs" aria-label={label}>
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end className={({ isActive }) => (isActive ? 'section-tab is-active' : 'section-tab')}>
          {t.label}
          {t.badge === 'saved' && saved > 0 && <span className="tab-count" aria-label={`, ${saved} gemerkt`}> ({saved})</span>}
        </NavLink>
      ))}
    </nav>
  );
}
