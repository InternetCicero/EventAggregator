import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import SectionTabs from '../components/SectionTabs';
import { useAuth } from '../lib/auth';
import { httpHref } from '../lib/safeUrl';
import { DISCOVER_TABS } from '../lib/sections';
import { FORMATS, FORMAT_LABEL, LICENSE_NOTICE, MATERIALS as data } from '../lib/materials';

function MaterialCard({ m, from }) {
  return (
    <Link to={`/materialien/${m.id}`} state={{ from }} className="event-card material-card">
      <div className="event-card-badges">
        <div className="event-card-category">{m.category}</div>
        <div className="event-card-format">{FORMAT_LABEL[m.type] || m.type}</div>
      </div>
      <h3 className="event-card-title">{m.title}</h3>
      <p>{m.description}</p>
      <span className="material-more">Ansehen →</span>
    </Link>
  );
}

// Mit Punkten freischaltbare Materialien (Spec 2026-12-14-geschuetzte-ressourcen), nur mit Konto
function UnlockableMaterials() {
  const { status } = useAuth();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api.auth.resources().then(setData).catch((e) => setMsg(e.message)), []);
  useEffect(() => {
    if (status === 'user') load();
  }, [status, load]);
  if (status === 'off') return null;
  if (status !== 'user')
    return (
      <section className="material-unlock">
        <h2 className="day-heading">Mit Punkten freischalten</h2>
        <p className="hint">
          <Link to="/anmelden">Melde dich an</Link>, sammle Punkte durch Teilnahmen, Kontakte und Projekte und schalte damit weitere Materialien frei.
        </p>
      </section>
    );
  if (!data) return msg ? <p role="alert">{msg}</p> : null;
  if (data.items.length === 0) return null;
  const unlock = (r) => async () => {
    setMsg(null);
    try {
      await api.auth.unlockResource(r.id);
      setMsg(`„${r.title}“ ist freigeschaltet.`);
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  };
  const openLink = (r) => async () => {
    try {
      const c = await api.auth.resourceLink(r.id);
      const href = httpHref(c.url);
      if (href) window.open(href, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setMsg(e.message);
    }
  };
  return (
    <section className="material-unlock">
      <h2 className="day-heading">Mit Punkten freischalten</h2>
      <p className="hint">
        Dein Guthaben: <strong>{data.balance} Punkte</strong>. Punkte kommen aus Teilnahmen, Kontakten und Projekten, dein Level sinkt durch das Freischalten nie.
      </p>
      <div className="event-grid">
        {data.items.map((r) => (
          <div key={r.id} className="event-card material-card">
            <div className="event-card-badges">
              <div className="event-card-format">{r.unlocked ? 'Freigeschaltet' : `${r.cost} Punkte`}</div>
            </div>
            <h3 className="event-card-title">{r.title}</h3>
            <p>{r.description}</p>
            {r.unlocked ? (
              r.type === 'link' ? (
                <button type="button" onClick={openLink(r)}>
                  Öffnen
                </button>
              ) : (
                <a className="btn-link" href={`/api/me/resources/${encodeURIComponent(r.id)}/content`} download>
                  Herunterladen
                </a>
              )
            ) : (
              <>
                <button type="button" disabled={data.balance < r.cost} onClick={unlock(r)}>
                  Für {r.cost} Punkte freischalten
                </button>
                {data.balance < r.cost && <p className="hint">Dir fehlen noch {r.cost - data.balance} Punkte.</p>}
              </>
            )}
          </div>
        ))}
      </div>
      {msg && (
        <p className="hint" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}

function FilterRow({ label, options, value, onChange }) {
  return (
    <div className="material-filter" role="group" aria-label={label}>
      <span className="material-filter-label">{label}</span>
      {[['', 'Alle'], ...options].map(([key, text]) => (
        <button
          key={key || 'alle'}
          type="button"
          className={`btn-ghost${value === key ? ' is-active' : ''}`}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export default function Materialien() {
  // Filter stehen in der Adresse (?thema=…&format=…), damit "Zurück" sie wiederherstellt.
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const category = data.categories.includes(params.get('thema')) ? params.get('thema') : '';
  const format = FORMAT_LABEL[params.get('format')] ? params.get('format') : '';

  function setFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next);
  }

  const presentFormats = FORMATS.filter(([key]) => data.items.some((m) => m.type === key));
  const items = data.items.filter(
    (m) => (!category || m.category === category) && (!format || m.type === format),
  );

  return (
    <section>
      <SectionTabs tabs={DISCOVER_TABS} label="Entdecken" />
      <h1>Materialien</h1>
      <p className="hint">
        Prompts und Vorlagen für Bewerbung und Karrierestart, kostenlos und ohne Anmeldung, dazu externe Angebote (dort
        gelten eigene Bedingungen, teils mit Anmeldung oder Kosten). Die Materialien sind
        Hilfestellungen ohne Erfolgsgarantie. Bitte tragen Sie in KI-Tools keine echten persönlichen Daten ein, die Prompts
        arbeiten mit Platzhaltern.
      </p>

      {data.items.length > 0 && (
        <>
          <FilterRow
            label="Thema"
            options={data.categories.map((c) => [c, c])}
            value={category}
            onChange={(v) => setFilter('thema', v)}
          />
          <FilterRow label="Format" options={presentFormats} value={format} onChange={(v) => setFilter('format', v)} />
        </>
      )}

      {data.items.length === 0 ? (
        <p>Noch keine Materialien vorhanden.</p>
      ) : items.length === 0 ? (
        <p>Keine Materialien für diese Auswahl.</p>
      ) : (
        <div className="event-grid">
          {items.map((m) => (
            <MaterialCard key={m.id} m={m} from={location.search} />
          ))}
        </div>
      )}

      <UnlockableMaterials />

      <p className="material-license">{LICENSE_NOTICE} Externe Angebote und Materialien mit eigenem Lizenzhinweis sind ausgenommen.</p>
    </section>
  );
}
