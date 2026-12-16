import { NavLink } from 'react-router-dom';

// Umschalter Liste · Rangliste im Reiter „Kontakte“ (Spec 2026-12-15-netzwerk-zielbild, Abschnitt 4)
export default function ContactsSwitch() {
  const cls = ({ isActive }) => (isActive ? 'seg is-active' : 'seg');
  return (
    <div className="segmented" role="group" aria-label="Ansicht">
      <NavLink to="/netzwerk" end className={cls}>
        Liste
      </NavLink>
      <NavLink to="/netzwerk/rangliste" end className={cls}>
        Rangliste
      </NavLink>
    </div>
  );
}
