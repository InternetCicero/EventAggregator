import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import {
  DEGREE_LABELS,
  WORK_MODE_LABELS,
  jobTypeLabel,
} from "../lib/jobLabels";

// Ohne Konto sind Stellen gesperrt: nur Art, Abschluss, Ort und Modus, Titel und Firma erst nach der Anmeldung (Spec 2026-12-15-jobs-nur-mit-konto)
export default function JobTeasers({ meta, limit }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    api
      .getJobsTeaser()
      .then(setData)
      .catch(() => setData({ total: 0, items: [] }));
  }, []);
  const items = data ? (limit ? data.items.slice(0, limit) : data.items) : [];
  return (
    <>
      <p className="hint">
        {data?.total > 0
          ? `${data.total} ${data.total === 1 ? "Stelle wartet" : "Stellen warten"} auf dich. `
          : ""}
        <Link to="/anmelden">Melde dich an</Link>, um Titel, Firma und
        Bewerbungslink zu sehen.
      </p>
      <div className="event-grid">
        {items.map((t, i) => (
          <article
            key={i}
            className="event-card job-card job-card-locked"
            aria-label="Gesperrte Stelle"
          >
            <div className="event-card-badges">
              <div className="event-card-category">
                {jobTypeLabel(meta, t.job_type)}
              </div>
              {t.degree_level && (
                <div className="event-card-format">
                  {DEGREE_LABELS[t.degree_level]}
                </div>
              )}
            </div>
            <h3 className="event-card-title">
              <span aria-hidden="true">🔒 </span>Stelle nach Anmeldung sichtbar
            </h3>
            <div className="event-card-meta">
              {t.location && <span>{t.location}</span>}
              {t.work_mode && <span>{WORK_MODE_LABELS[t.work_mode]}</span>}
            </div>
            <Link className="btn-link" to="/anmelden">
              Anmelden, um freizuschalten
            </Link>
          </article>
        ))}
      </div>
    </>
  );
}
