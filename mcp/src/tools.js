const { z } = require('zod');

// Listen werden gekürzt, damit der Chat nicht überläuft; "gesamt" zeigt die echte Menge
function cap(list, limit) {
  const items = Array.isArray(list) ? list : [];
  return { gesamt: items.length, angezeigt: Math.min(items.length, limit), items: items.slice(0, limit) };
}

const limit = z.number().int().min(1).max(200).default(30).describe('Höchstzahl der Einträge');
const status = z.enum(['pending', 'approved', 'rejected']).default('pending');

// Jedes Werkzeug: Name, Beschreibung, Eingabe und eine Funktion (client, input) → JSON
const tools = [
  {
    name: 'status',
    description: 'Ist die Seite erreichbar? Zeigt, ob Konten und LinkedIn-Anmeldung eingeschaltet sind.',
    input: {},
    run: (c) => c.get('/api/health'),
  },
  {
    name: 'statistik',
    description: 'Besucher und Aufrufe (nur Aggregate, keine Personen). Zeitraum optional als YYYY-MM-DD.',
    input: {
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      granularity: z.enum(['day', 'week', 'month']).optional(),
    },
    run: (c, i) => c.get('/api/admin/stats', i),
  },
  {
    name: 'events',
    description: 'Events nach Status (pending = wartet auf Freigabe). Nur Kurzfassung.',
    input: { status, duplicates: z.boolean().default(false).describe('nur mögliche Dubletten'), limit },
    run: async (c, i) => {
      const list = await c.get('/api/admin/events', { status: i.status, duplicates: i.duplicates ? '1' : undefined });
      const short = (Array.isArray(list) ? list : []).map((e) => ({ id: e.id, title: e.title, start: e.start_date, category: e.category, ort: e.location, status: e.status, quelle: e.source }));
      return cap(short, i.limit);
    },
  },
  {
    name: 'jobs',
    description: 'Stellen und Praktika nach Status (pending = wartet auf Freigabe). Nur Kurzfassung.',
    input: { status, limit },
    run: async (c, i) => {
      const list = await c.get('/api/admin/jobs', { status: i.status });
      const short = (Array.isArray(list) ? list : []).map((j) => ({ id: j.id, title: j.title, firma: j.company_name, art: j.job_type, ort: j.location, status: j.status }));
      return cap(short, i.limit);
    },
  },
  {
    name: 'quellen',
    description: 'Event-Quellen mit Zustand und letztem Lauf.',
    input: { limit },
    run: async (c, i) => {
      const list = await c.get('/api/admin/sources');
      const short = (Array.isArray(list) ? list : []).map((q) => ({ id: q.id, name: q.name, url: q.list_url, category: q.category, aktiv: !!q.active, letzterLauf: q.last_run_at, ergebnis: q.last_run_status }));
      return cap(short, i.limit);
    },
  },
  {
    name: 'zugangscodes',
    description: 'Zugangscodes (nur Bezeichnung, Nutzung und Ablauf, nie der Code selbst).',
    input: { limit },
    run: async (c, i) => cap(await c.get('/api/admin/access/codes'), i.limit),
  },
  {
    name: 'konten',
    description: 'Konten mit maskierter E-Mail, Status und letzter Anmeldung.',
    input: { limit },
    run: async (c, i) => cap(await c.get('/api/admin/access/users'), i.limit),
  },
  {
    name: 'meldungen',
    description: 'Gemeldete Profile und Projekte; offene zuerst.',
    input: { nur_offene: z.boolean().default(true), limit },
    run: async (c, i) => {
      const list = await c.get('/api/admin/access/reports');
      const items = (Array.isArray(list) ? list : []).filter((r) => !i.nur_offene || !r.handledAt);
      return cap(items, i.limit);
    },
  },
  {
    name: 'ressourcen',
    description: 'Freischaltungen der geschützten Materialien (aggregiert).',
    input: {},
    run: (c) => c.get('/api/admin/access/resources'),
  },
  {
    name: 'sicherheitslog',
    description: 'Letzte Einträge des Sicherheitsprotokolls (IP gekürzt, ohne Klartexte).',
    input: { limit: z.number().int().min(1).max(200).default(50) },
    run: (c, i) => c.get('/api/admin/access/log', { limit: i.limit }),
  },
  {
    name: 'warnungen',
    description: 'Auffällige Häufungen der letzten 24 Stunden (fehlgeschlagene Anmeldungen, Mail-Probleme, Code-Raten).',
    input: {},
    run: (c) => c.get('/api/admin/access/alerts'),
  },
];

module.exports = { tools, cap };
