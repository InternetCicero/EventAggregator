import { Link } from 'react-router-dom';
import ProfileTabs from '../components/ProfileTabs';
import IconButton from '../components/IconButton';
import { TrashIcon } from '../components/Icons';
import { clearAttendance, useAttendance } from '../lib/attendance';

const fmt = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

// "Ich" -> Zusagen: eigene Zusagen und Teilnahmen (Spec 2026-12-14-teilnahme-xp)
export default function Zusagen() {
  const { items, enabled, accountsOn, loaded } = useAttendance();
  const going = items.filter((i) => i.status === 'going');
  const done = items.filter((i) => i.status === 'attended');
  return (
    <div className="event-list-page">
      <ProfileTabs />
      <div className="page-intro">
        <h1>Zusagen und Teilnahmen</h1>
        <p className="hint">Eine Zusage bringt keine XP. XP gibt es, wenn du nach dem Event „war dabei“ bestätigst.</p>
        <p className="hint">
          Event schon vorbei? Beendete Events der letzten 14 Tage stehen <Link to="/#recent-events-title">unten auf der Event-Seite</Link>.
        </p>
      </div>
      {!accountsOn && <p className="hint">Konten sind derzeit nicht verfügbar.</p>}
      {accountsOn && !enabled && (
        <p>
          <Link to="/anmelden">Anmelden</Link>, um Teilnahmen einzutragen und XP zu sammeln.
        </p>
      )}
      {enabled && loaded && (
        <>
          <section>
            <h2 className="day-heading">Ich gehe hin ({going.length})</h2>
            {going.length === 0 && <p className="hint">Noch nichts vorgemerkt. Auf einer Eventkarte „Ich gehe hin“ wählen.</p>}
            <ul className="attendance-list">
              {going.map((i) => (
                <li key={i.eventId} className="contact-row">
                  <div className="contact-main">
                    <strong>{i.title}</strong> <span className="hint">{fmt(i.start)}</span>
                  </div>
                  <div className="row-actions">
                    <IconButton icon={TrashIcon} label={`Zusage entfernen: ${i.title}`} onClick={() => clearAttendance(i.eventId)} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="day-heading">War dabei ({done.length})</h2>
            {done.length === 0 && <p className="hint">Noch keine Teilnahme eingetragen.</p>}
            <ul className="attendance-list">
              {done.map((i) => (
                <li key={i.eventId} className="contact-row">
                  <div className="contact-main">
                    <strong>{i.title}</strong> <span className="hint">{fmt(i.start)}</span>
                    {i.proof && <span className="hint"> · Nachweis: {i.proof}</span>}
                  </div>
                  <div className="row-actions">
                    <IconButton icon={TrashIcon} label={`Teilnahme entfernen: ${i.title}`} onClick={() => clearAttendance(i.eventId)} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
