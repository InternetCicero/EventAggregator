import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import JobCard from '../components/JobCard';
import SectionTabs from '../components/SectionTabs';
import { JOB_TABS } from '../lib/sections';
import JobFilters from '../components/JobFilters';
import { emptyJobFilters } from '../lib/jobForm';
import { rankJobs } from '../lib/matching';
import { todayIso } from '../lib/matching/dates';
import { isActive, loadProfile } from '../lib/matching/profile';
import { useSignals } from '../lib/signals';
import { useAuth } from '../lib/auth';
import JobTeasers from '../components/JobTeasers';

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function JobList() {
  const [meta, setMeta] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [filters, setFilters] = useState(emptyJobFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profile] = useState(() => loadProfile(browserStorage()));
  const [onlyFitting, setOnlyFitting] = useState(false);
  const signals = useSignals();
  const { status } = useAuth();
  const locked = status === 'anon'; // Stellen gibt es nur mit Konto

  useEffect(() => {
    api.getJobsMeta().then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (status === 'loading' || status === 'anon') return;
    setLoading(true);
    setError(null);
    api
      .getJobs(filters)
      .then(setJobs)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [filters, status]);

  const active = isActive(profile);
  // Nach Passung sortiert; das Profil bleibt im Browser, mit Konto kommt nur das Erfahrungssignal dazu
  const shown = useMemo(() => {
    if (!active) return jobs.map((item) => ({ item, reasons: [] }));
    const r = rankJobs(jobs, profile, { today: todayIso(), signals });
    const fitting = [...r.top, ...r.maybe];
    if (onlyFitting) return fitting;
    const ids = new Set(fitting.map((x) => x.item.id));
    return [...fitting, ...jobs.filter((j) => !ids.has(j.id)).map((item) => ({ item, reasons: [] }))];
  }, [jobs, profile, active, signals, onlyFitting]);

  const anyFilter = Object.values(filters).some(Boolean);

  return (
    <div className="event-list-page">
      <SectionTabs tabs={JOB_TABS} label="Jobs & Praktika" />
      <div className="page-intro">
        <h1>Jobs & Praktika</h1>
        <p className="hint">
          Kuratiert und empfohlen aus dem Netzwerk. Etwas Passendes gesehen?{' '}
          <Link to="/jobs/einreichen">Stelle einreichen</Link>
        </p>
      </div>

      {locked ? (
        <JobTeasers meta={meta} />
      ) : (
        <>
        <JobFilters filters={filters} onChange={setFilters} meta={meta} resultCount={loading ? null : jobs.length} />

        {error && <p className="error">Fehler: {error}</p>}
        {!loading && !error && jobs.length === 0 && (
          <p className="hint">
            {anyFilter ? (
              <>
                Keine Stellen zu diesen Filtern.{' '}
                <button type="button" className="link-button" onClick={() => setFilters(emptyJobFilters)}>
                  Filter zurücksetzen
                </button>
              </>
            ) : (
              <>
                Noch keine Stellen. Kennst du eine? <Link to="/jobs/einreichen">Jetzt einreichen</Link>
              </>
            )}
          </p>
        )}

        {active && (
          <label className="check-row">
            <input type="checkbox" checked={onlyFitting} onChange={(e) => setOnlyFitting(e.target.checked)} /> Nur passende Stellen zeigen
          </label>
        )}
        {active && <p className="hint">Nach Passung zu deinem Profil sortiert.</p>}
        <div className="event-grid">
          {shown.map((r) => (
            <JobCard key={r.item.id} job={r.item} meta={meta} reasons={r.reasons} />
          ))}
        </div>
        </>
      )}
    </div>
  );
}
