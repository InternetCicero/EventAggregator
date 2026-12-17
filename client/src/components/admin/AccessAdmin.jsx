import { useEffect, useState } from 'react';
import { api } from '../../api';

const dateOf = (ms) => (ms ? new Date(ms).toLocaleString('de-DE') : '–');

// Admin: Zugangscodes, Konten (E-Mail maskiert) und Alarme
export default function AccessAdmin() {
  const [codes, setCodes] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [alerts, setAlerts] = useState({});
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [form, setForm] = useState({ label: '', maxUses: '', expiresInDays: '' });

  function load() {
    setError('');
    Promise.all([api.admin.getAccessCodes(), api.admin.getAccounts(), api.admin.getAccessAlerts()])
      .then(([c, a, al]) => {
        setCodes(c);
        setAccounts(a);
        setAlerts(al);
      })
      .catch((err) => setError(err.status === 404 ? 'Konten sind auf dem Server nicht eingeschaltet.' : err.message));
  }
  useEffect(load, []);

  async function act(fn, ask) {
    if (ask && !confirm(ask)) return;
    try {
      await fn();
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function create(e) {
    e.preventDefault();
    setError('');
    try {
      const body = {
        label: form.label,
        maxUses: form.maxUses === '' ? null : Number(form.maxUses),
        expiresInDays: form.expiresInDays === '' ? null : Number(form.expiresInDays),
      };
      setCreated(await api.admin.createAccessCode(body));
      setForm({ label: '', maxUses: '', expiresInDays: '' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const alertEntries = Object.entries(alerts).filter(([, n]) => n > 0);

  return (
    <div className="access-admin">
      {error && <p className="error" role="alert">{error}</p>}
      {alertEntries.length > 0 && (
        <p className="error" role="status">
          Auffällig in den letzten 24 Stunden: {alertEntries.map(([k, n]) => `${k}: ${n}`).join(', ')}
        </p>
      )}

      <h2>Zugangscodes</h2>
      <form className="source-form" onSubmit={create}>
        <label>
          Herkunft (z. B. Name der Gruppe)
          <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required maxLength={80} />
        </label>
        <div className="form-row">
          <label>
            Höchstens wie oft nutzbar (leer = unbegrenzt)
            <input type="number" min="1" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} />
          </label>
          <label>
            Gültig für Tage (leer = unbegrenzt)
            <input type="number" min="1" max="3650" value={form.expiresInDays} onChange={(e) => setForm({ ...form, expiresInDays: e.target.value })} />
          </label>
        </div>
        <button type="submit">Code erzeugen</button>
      </form>
      {created && (
        <div className="konto-box" role="status">
          <p>
            Neuer Code: <code className="access-code">{created.code}</code>
          </p>
          <p className="hint">{created.hinweis} Kopieren Sie ihn jetzt.</p>
          <button type="button" className="btn-ghost" onClick={() => setCreated(null)}>
            Ausblenden
          </button>
        </div>
      )}
      <table className="access-table">
        <thead>
          <tr><th>Herkunft</th><th>Genutzt</th><th>Läuft ab</th><th>Status</th><th /></tr>
        </thead>
        <tbody>
          {codes.map((c) => (
            <tr key={c.id}>
              <td>{c.label}</td>
              <td>{c.uses}{c.max_uses ? ` / ${c.max_uses}` : ''}</td>
              <td>{dateOf(c.expires_at)}</td>
              <td>{c.revoked_at ? 'widerrufen' : 'aktiv'}</td>
              <td>
                {!c.revoked_at && (
                  <button type="button" className="btn-danger" onClick={() => act(() => api.admin.revokeAccessCode(c.id), `Code „${c.label}“ widerrufen?`)}>
                    Widerrufen
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Konten</h2>
      <p className="hint">E-Mail-Adressen sind maskiert. Löschen entfernt das Konto samt Daten sofort. „Einladungen“ ist das Kontingent der Person (Standard 5, einladen ab Level 2).</p>
      <table className="access-table">
        <thead>
          <tr><th>E-Mail</th><th>Herkunft</th><th>Eingeladen von</th><th>Einladungen</th><th>Status</th><th>Letzte Anmeldung</th><th /></tr>
        </thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.id}>
              <td>{a.email}</td>
              <td>{a.origin_label}</td>
              <td>{a.invited_by ? accounts.find((x) => x.id === a.invited_by)?.email ?? `Konto ${a.invited_by}` : ''}</td>
              <td>
                <input
                  className="invite-quota"
                  type="number"
                  min="0"
                  max="100"
                  defaultValue={a.invite_quota}
                  aria-label={`Einladungen von ${a.email}`}
                  onBlur={(e) => Number(e.target.value) !== a.invite_quota && act(() => api.admin.setInviteQuota(a.id, Number(e.target.value)))}
                />{' '}
                <button type="button" className="btn-ghost" onClick={() => act(() => api.admin.revokeOpenInvites(a.id), 'Alle offenen Einladungen dieser Person sperren?')}>Offene sperren</button>
              </td>
              <td>{a.status}</td>
              <td>{dateOf(a.last_login_at)}</td>
              <td className="access-actions">
                {a.status === 'active' && <button type="button" className="btn-ghost" onClick={() => act(() => api.admin.disableAccount(a.id), 'Konto sperren?')}>Sperren</button>}
                {a.status === 'disabled' && <button type="button" className="btn-ghost" onClick={() => act(() => api.admin.enableAccount(a.id))}>Entsperren</button>}
                <button type="button" className="btn-danger" onClick={() => act(() => api.admin.deleteAccount(a.id), 'Konto endgültig löschen?')}>Löschen</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
