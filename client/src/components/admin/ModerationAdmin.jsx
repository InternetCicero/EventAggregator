import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';

// Admin: Meldungen zu öffentlichen Profilen, Ausblenden und Wiedereinblenden
export default function ModerationAdmin() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [res, setRes] = useState([]);
  const load = useCallback(() => api.admin.getReports().then(setItems).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
    api.admin.getResourceStats().then(setRes).catch(() => {});
  }, [load]);
  const run = (fn) => fn().then(load).catch((e) => setError(e.message));
  if (!items) return <p className="hint">{error || 'Lädt …'}</p>;
  return (
    <section>
      <h2>Meldungen</h2>
      {error && <p role="alert">{error}</p>}
      {items.length === 0 && <p className="hint">Keine Meldungen.</p>}
      <table className="admin-table">
        <thead>
          <tr>
            <th>Ziel</th>
            <th>Grund</th>
            <th>Meldungen</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id}>
              <td>{r.kind === 'project' ? 'Projekt: ' : ''}{r.displayName || '(gelöscht)'}</td>
              <td>{r.reason}</td>
              <td>{r.total}</td>
              <td>{r.hidden ? 'ausgeblendet' : r.handledAt ? 'erledigt' : 'offen'}</td>
              <td>
                {!r.handledAt && (
                  <button type="button" className="btn-ghost" onClick={() => run(() => api.admin.handleReport(r.id))}>
                    Erledigt
                  </button>
                )}
                {r.displayName &&
                  (r.hidden ? (
                    <button type="button" className="btn-ghost" onClick={() => run(() => (r.kind === 'project' ? api.admin.unhideProject : api.admin.unhideProfile)(r.targetId))}>
                      Einblenden
                    </button>
                  ) : (
                    <button type="button" className="btn-ghost btn-danger" onClick={() => run(() => (r.kind === 'project' ? api.admin.hideProject : api.admin.hideProfile)(r.targetId))}>
                      Ausblenden
                    </button>
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {res.length > 0 && (
        <>
          <h2>Freischaltungen</h2>
          <ul>
            {res.map((r) => (
              <li key={r.id}>
                {r.title} ({r.cost} Punkte): {r.unlocks}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
