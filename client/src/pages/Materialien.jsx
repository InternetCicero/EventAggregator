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
        <div className="event-card-format">Frei</div>
      </div>
      <h3 className="event-card-title">{m.title}</h3>
      <p>{m.description}</p>
      <span className="material-more">Ansehen →</span>
    </Link>
  );
}

// Material mit Preis (Spec 2026-12-14-geschuetzte-ressourcen): gleiche Karte, Inhalt erst nach Freischaltung mit Punkten
function PricedCard({ r, balance, anon, onUnlock, onOpenLink }) {
  return (
    <div className="event-card material-card">
      <div className="event-card-badges">
        {r.category && <div className="event-card-category">{r.category}</div>}
        <div className="event-card-format">{FORMAT_LABEL[r.type] || r.type}</div>
        <div className="event-card-format">{r.unlocked ? 'Freigeschaltet' : `${r.cost} Punkte`}</div>
      </div>
      <h3 className="event-card-title">{r.title}</h3>
      <p>{r.description}</p>
      {r.unlocked ? (
        r.type === 'link' ? (
          <button type="button" onClick={() => onOpenLink(r)}>
            Öffnen
          </button>
        ) : (
          <a className="btn-link" href={`/api/me/resources/${encodeURIComponent(r.id)}/content`} download>
            Herunterladen
          </a>
        )
      ) : anon ? (
        <Link className="btn-link" to="/anmelden">
          Anmelden, um freizuschalten
        </Link>
      ) : (
        <>
          <button type="button" disabled={balance < r.cost} onClick={() => onUnlock(r)}>
            Für {r.cost} Punkte freischalten
          </button>
          {balance < r.cost && <p className="hint">Dir fehlen noch {r.cost - balance} Punkte.</p>}
        </>
      )}
    </div>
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
  // Filter stehen in der Adresse (?thema=…&format=…&zugang=…), damit "Zurück" sie wiederherstellt.
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { status } = useAuth();
  const [priced, setPriced] = useState(null);
  const [teasers, setTeasers] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api.auth.resources().then(setPriced).catch((e) => setMsg(e.message)), []);
  useEffect(() => {
    if (status === 'user') load();
  }, [status, load]);
  useEffect(() => {
    // Ohne Konto: nur die Vorschau (Titel, Preis), kein Inhalt
    if (status === 'anon') api.auth.resourceTeasers().then((r) => setTeasers(r.items)).catch(() => setTeasers([]));
  }, [status]);
  const category = data.categories.includes(params.get('thema')) ? params.get('thema') : '';
  const format = FORMAT_LABEL[params.get('format')] ? params.get('format') : '';
  const access = ['frei', 'punkte'].includes(params.get('zugang')) ? params.get('zugang') : '';

  function setFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next);
  }
  async function unlock(r) {
    setMsg(null);
    try {
      await api.auth.unlockResource(r.id);
      setMsg(`„${r.title}“ ist freigeschaltet.`);
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  }
  async function openLink(r) {
    try {
      const c = await api.auth.resourceLink(r.id);
      const href = httpHref(c.url);
      if (href) window.open(href, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setMsg(e.message);
    }
  }

  const anon = status === 'anon';
  const pricedItems = anon ? (teasers ?? []).map((t) => ({ ...t, unlocked: false })) : (priced?.items ?? []);
  const free = data.items.filter((m) => (!category || m.category === category) && (!format || m.type === format) && access !== 'punkte');
  const paid = pricedItems.filter((r) => (!category || r.category === category) && (!format || r.type === format) && access !== 'frei');
  const presentFormats = FORMATS.filter(([key]) => data.items.some((m) => m.type === key) || pricedItems.some((r) => r.type === key));
  const total = data.items.length + pricedItems.length;

  return (
    <section>
      <SectionTabs tabs={DISCOVER_TABS} label="Entdecken" />
      <h1>Materialien</h1>
      <p className="hint">
        Prompts und Vorlagen für Bewerbung und Karrierestart. Vieles ist frei und ohne Anmeldung nutzbar, einiges schaltest du mit Punkten frei, die du durch Teilnahmen, Kontakte und
        Projekte sammelst (dein Level sinkt dadurch nie). Dazu kommen externe Angebote mit eigenen Bedingungen. Die Materialien sind Hilfestellungen ohne Erfolgsgarantie. Bitte tragen Sie in
        KI-Tools keine echten persönlichen Daten ein, die Prompts arbeiten mit Platzhaltern.
      </p>
      {status === 'user' && priced && (
        <p>
          Dein Guthaben: <strong>{priced.balance} Punkte</strong>
        </p>
      )}
      {anon && (
        <p className="hint">
          Die Materialien mit Punkten siehst du schon jetzt. <Link to="/anmelden">Melde dich an</Link>, um Punkte zu sammeln und sie freizuschalten.
        </p>
      )}

      {total > 0 && (
        <>
          <FilterRow label="Thema" options={data.categories.map((c) => [c, c])} value={category} onChange={(v) => setFilter('thema', v)} />
          <FilterRow label="Format" options={presentFormats} value={format} onChange={(v) => setFilter('format', v)} />
          {pricedItems.length > 0 && (
            <FilterRow label="Zugang" options={[['frei', 'Frei'], ['punkte', 'Mit Punkten']]} value={access} onChange={(v) => setFilter('zugang', v)} />
          )}
        </>
      )}

      {total === 0 ? (
        <p>Noch keine Materialien vorhanden.</p>
      ) : free.length + paid.length === 0 ? (
        <p>Keine Materialien für diese Auswahl.</p>
      ) : (
        <div className="event-grid">
          {free.map((m) => (
            <MaterialCard key={m.id} m={m} from={location.search} />
          ))}
          {paid.map((r) => (
            <PricedCard key={r.id} r={r} balance={priced?.balance ?? 0} anon={anon} onUnlock={unlock} onOpenLink={openLink} />
          ))}
        </div>
      )}
      {msg && (
        <p className="hint" role="status">
          {msg}
        </p>
      )}

      <p className="material-license">{LICENSE_NOTICE} Externe Angebote und Materialien mit eigenem Lizenzhinweis sind ausgenommen.</p>
    </section>
  );
}
