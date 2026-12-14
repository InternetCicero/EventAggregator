import { Link } from 'react-router-dom';
import ProfileTabs from '../components/ProfileTabs';
import { useAttendance } from '../lib/attendance';

// "Ich" -> Statistik: Level, XP, Events und Themen (Spec 2026-12-14-teilnahme-xp)
export default function Statistik() {
  const { stats, enabled, accountsOn, loaded } = useAttendance();
  const max = stats ? Math.max(1, ...stats.byCategory.map((c) => c.count)) : 1;
  return (
    <div className="event-list-page">
      <ProfileTabs />
      <div className="page-intro">
        <h1>Meine Statistik</h1>
        <p className="hint">XP gibt es nur mit Konto und nur für Getanes. Das Level sinkt nie.</p>
      </div>
      {!accountsOn && <p className="hint">Konten sind derzeit nicht verfügbar.</p>}
      {accountsOn && !enabled && (
        <p>
          <Link to="/anmelden">Anmelden</Link>, um XP und Statistik zu sehen.
        </p>
      )}
      {enabled && loaded && stats && (
        <>
          <section className="stats-level">
            <h2>Level {stats.level}</h2>
            <div className="goal-stand-bar stats-xpbar" role="img" aria-label={`Level ${stats.level}, ${stats.xp} XP, noch ${stats.to - stats.xp} XP bis Level ${stats.level + 1}`}>
              <span className="is-on" style={{ flex: stats.intoLevel || 0 }} />
              <span style={{ flex: Math.max(0, stats.span - stats.intoLevel) }} />
            </div>
            <p className="hint">
              {stats.xp} XP · noch {stats.to - stats.xp} bis Level {stats.level + 1}
            </p>
          </section>
          <section className="stats-numbers">
            <p>
              <strong>{stats.attended}</strong> Events besucht · <strong>{stats.going}</strong> vorgemerkt
            </p>
          </section>
          <section>
            <h2 className="day-heading">Themen</h2>
            {stats.byCategory.length === 0 && <p className="hint">Noch keine Teilnahmen.</p>}
            <ul className="stats-bars">
              {stats.byCategory.map((c) => (
                <li key={c.category}>
                  <span>{c.category}</span>
                  <span className="stats-bar" aria-hidden="true">
                    <span style={{ width: `${(c.count / max) * 100}%` }} />
                  </span>
                  <span>{c.count}</span>
                </li>
              ))}
            </ul>
          </section>
          {stats.byMonth.length > 0 && (
            <section>
              <h2 className="day-heading">Verlauf</h2>
              <ul className="stats-months">
                {stats.byMonth.map((m) => (
                  <li key={m.month}>
                    {m.month}: {m.count}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
