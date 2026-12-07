// Kalenderdatei (.ics, RFC 5545) für Events. Wird komplett im Browser erzeugt, es geht keine Anfrage
// an einen Server (Spec 2026-12-07-arbeitsstil-check, Teil C). Rein und ohne DOM, nur downloadIcs braucht den Browser.

export const PRODID = '-//Student Hub//Events//DE';
export const UID_DOMAIN = 'student.laurenz-polanski.de';
export const SITE_URL = 'https://student.laurenz-polanski.de/';
export const DEFAULT_DURATION_HOURS = 2;
const MAX_DESCRIPTION = 600;

const pad = (n, len = 2) => String(n).padStart(len, '0');

// "2026-12-08T18:30" oder "2026-12-08" (auch mit Sekunden) -> { y, m, d, hh, mm, hasTime } oder null
export function parseLocal(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(value || ''));
  if (!m) return null;
  const [, y, mo, d, hh = '00', mm = '00'] = m;
  const date = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mm));
  if (date.getUTCFullYear() !== +y || date.getUTCMonth() !== +mo - 1 || date.getUTCDate() !== +d) return null;
  return { date, hasTime: !(hh === '00' && mm === '00') };
}

const dateStr = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const timeStr = (d) => `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const addHours = (d, n) => new Date(d.getTime() + n * 3600000);
const sameDay = (a, b) => dateStr(a) === dateStr(b);

// Zeitpunkt in UTC für DTSTAMP: JJJJMMTTTHHMMSSZ
export function utcStamp(now = new Date()) {
  return `${dateStr(now)}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
}

// Textwerte maskieren: Backslash, Semikolon, Komma, Zeilenumbruch
export function escapeText(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const encoder = new TextEncoder();

// Zeilen länger als 75 Oktette falten (Fortsetzung beginnt mit einem Leerzeichen), nie mitten im Zeichen
export function foldLine(line) {
  const out = [];
  let current = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > limit) {
      out.push(current);
      current = ' ';
      bytes = 1;
      limit = 75;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n');
}

function truncate(text, max) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

// Start und Ende nach den Regeln der Spec:
// - 00:00 oder nur Datum = Ganztagstermin (Ende exklusiv am Folgetag, bei Enddatum nach dem letzten Tag)
// - mit Uhrzeit: Ortszeit ohne Zeitzone; Ende aus end_date, sonst Start + 2 Stunden
export function eventTimes(event) {
  const start = parseLocal(event.start_date);
  if (!start) return null;
  const end = parseLocal(event.end_date);
  const endAfterStart = end && end.date.getTime() > start.date.getTime();

  if (!start.hasTime) {
    const last = end && end.date.getTime() >= start.date.getTime() ? end.date : start.date;
    return { allDay: true, start: start.date, end: addDays(new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), last.getUTCDate())), 1) };
  }
  if (endAfterStart) {
    // Enddatum ohne Uhrzeit an einem späteren Tag: der Termin reicht durch diesen Tag
    const stop = !end.hasTime && !sameDay(start.date, end.date) ? addDays(end.date, 1) : end.date;
    return { allDay: false, start: start.date, end: stop };
  }
  return { allDay: false, start: start.date, end: addHours(start.date, DEFAULT_DURATION_HOURS) };
}

export function eventUid(event) {
  return `event-${event.id}@${UID_DOMAIN}`;
}

function description(event) {
  const parts = [];
  const text = truncate(event.description, MAX_DESCRIPTION);
  if (text) parts.push(text);
  if (event.location) parts.push(`Ort: ${truncate(event.location, 200)}`);
  if (event.source && event.source !== 'manual') parts.push(`Quelle: ${event.source}`);
  parts.push('Uhrzeit in Ortszeit am Veranstaltungsort. Gefunden auf Student Hub.');
  parts.push(SITE_URL);
  return parts.join('\n\n');
}

// Zeilen eines VEVENT; null, wenn das Startdatum fehlt oder ungültig ist
export function eventLines(event, now = new Date()) {
  const t = eventTimes(event);
  if (!t) return null;
  const lines = ['BEGIN:VEVENT', `UID:${eventUid(event)}`, `DTSTAMP:${utcStamp(now)}`];
  if (t.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${dateStr(t.start)}`, `DTEND;VALUE=DATE:${dateStr(t.end)}`);
  } else {
    lines.push(`DTSTART:${dateStr(t.start)}T${timeStr(t.start)}`, `DTEND:${dateStr(t.end)}T${timeStr(t.end)}`);
  }
  lines.push(`SUMMARY:${escapeText(truncate(event.title, 250))}`);
  if (event.location) lines.push(`LOCATION:${escapeText(truncate(event.location, 250))}`);
  if (event.url && /^https:\/\/\S+$/.test(event.url)) lines.push(`URL:${event.url}`);
  if (event.category) lines.push(`CATEGORIES:${escapeText(event.category)}`);
  lines.push(`DESCRIPTION:${escapeText(description(event))}`, 'END:VEVENT');
  return lines;
}

// Ganze Kalenderdatei (CRLF, gefaltet); Events ohne gültiges Datum werden ausgelassen
export function buildCalendar(events, now = new Date()) {
  const body = events.flatMap((e) => eventLines(e, now) || []);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${PRODID}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Student Hub', ...body, 'END:VCALENDAR'];
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

export function countExportable(events) {
  return events.filter((e) => eventTimes(e)).length;
}

export function icsFilename(events) {
  if (events.length !== 1) return 'student-hub-events.ics';
  const slug = String(events[0].title || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return `${slug || 'event'}.ics`;
}

// Löst den Download im Browser aus; nur lokale Daten, keine Anfrage
export function downloadIcs(events, now = new Date()) {
  const blob = new Blob([buildCalendar(events, now)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = icsFilename(events);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
