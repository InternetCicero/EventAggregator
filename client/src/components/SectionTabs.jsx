import { NavLink, useLocation } from 'react-router-dom';
import { useSavedCount } from '../lib/useSaved';

// Reiterleiste innerhalb eines Bereichs (z. B. Für dich: Für dich · Events · Jobs · Materialien)
export default function SectionTabs({ tabs, label }) {
  const saved = useSavedCount();
  const { pathname } = useLocation();
  return (
    <nav className="section-tabs" aria-label={label}>
      {tabs.map((t) => {
        const active = pathname === t.to || (t.also ?? []).includes(pathname);
        return (
          <NavLink key={t.to} to={t.to} end className={active ? 'section-tab is-active' : 'section-tab'} aria-current={active ? 'page' : undefined}>
            {t.label}
            {t.badge === 'saved' && saved > 0 && <span className="tab-count" aria-label={`, ${saved} gemerkt`}> ({saved})</span>}
          </NavLink>
        );
      })}
    </nav>
  );
}
