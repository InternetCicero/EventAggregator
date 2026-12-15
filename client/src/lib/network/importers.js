// Kontakte importieren (Spec 2026-12-15-netzwerk-zielbild, Stufe J3): LinkedIn-Export (ZIP oder CSV), Google-/Outlook-CSV, vCard.
// Alles läuft im Browser. Die Kontaktliste wird nicht gespeichert und nicht hochgeladen; zum Abgleich gehen nur SHA-256-Werte
// von E-Mail-Adressen und LinkedIn-Kennungen an den Server (und auch nur, wenn man auf „Abgleichen“ tippt).

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_CONTACTS = 20000;
export const MAX_HASHES = 2000;

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

// Gleiche Normalform wie auf dem Server (server/src/auth/crypto.js normalizeEmail, social/contactMatch.js linkedinSlug)
export function normalizeEmail(value) {
  const e = String(value ?? '').trim().toLowerCase();
  return e.length >= 6 && e.length <= 254 && EMAIL_RE.test(e) && !e.includes('..') ? e : null;
}

export function linkedinSlug(url) {
  const m = /linkedin\.com\/in\/([^/?#\s]+)/i.exec(String(url ?? ''));
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]).toLowerCase();
  } catch {
    return m[1].toLowerCase();
  }
}

// CSV nach RFC 4180: Anführungszeichen, doppelte Anführungszeichen, Zeilenumbrüche in Feldern; Trenner Komma oder Semikolon
export function parseCsv(text) {
  const src = String(text ?? '').replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') (field += '"'), (i += 1);
        else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === delimiter) (row.push(field), (field = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

const isNameCol = (h) => /^(first name|vorname|given name)/i.test(h);
const isLastCol = (h) => /^(last name|nachname|family name)/i.test(h);
const isUrlCol = (h) => /^(url|profile url|linkedin)/i.test(h);
const isMailCol = (h) => /e-?mail/i.test(h) && !/type|typ|label/i.test(h);

// Zeilen einer CSV-Datei -> Kontakte. Die LinkedIn-Datei beginnt mit einem Hinweistext; die Kopfzeile wird gesucht.
export function contactsFromCsv(text) {
  const rows = parseCsv(text);
  // Kopfzellen sind kurz; so wird der lange Hinweistext am Anfang der LinkedIn-Datei nicht für die Kopfzeile gehalten
  const short = (r) => r.map((h) => (h.length <= 40 ? h : ''));
  // Eine Kopfzeile hat mehrere Spalten (oder steht ganz oben, z. B. bei einer Datei mit nur einer Spalte)
  const headerAt = rows.findIndex((r, i) => (i === 0 || r.filter((x) => x.trim()).length >= 2) && (short(r).some(isMailCol) || (short(r).some(isUrlCol) && short(r).some(isNameCol))));
  if (headerAt < 0) return [];
  const header = rows[headerAt].map((h) => h.trim());
  const out = [];
  for (const r of rows.slice(headerAt + 1)) {
    const emails = header.flatMap((h, i) => (isMailCol(h) ? [normalizeEmail(r[i])] : [])).filter(Boolean);
    const url = header.reduce((found, h, i) => found ?? (isUrlCol(h) ? linkedinSlug(r[i]) : null), null);
    const name = [header.findIndex(isNameCol), header.findIndex(isLastCol)].map((i) => (i >= 0 ? (r[i] ?? '').trim() : '')).filter(Boolean).join(' ');
    if (emails.length || url) out.push({ name, emails, linkedin: url });
    if (out.length >= MAX_CONTACTS) break;
  }
  return out;
}

// vCard 2.1 bis 4.0: FN, EMAIL, URL (nur LinkedIn)
export function contactsFromVcf(text) {
  const lines = String(text ?? '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/); // gefaltete Zeilen verbinden
  const out = [];
  let cur = null;
  for (const line of lines) {
    const upper = line.slice(0, 12).toUpperCase();
    if (upper.startsWith('BEGIN:VCARD')) cur = { name: '', emails: [], linkedin: null };
    else if (upper.startsWith('END:VCARD')) {
      if (cur && (cur.emails.length || cur.linkedin)) out.push(cur);
      cur = null;
      if (out.length >= MAX_CONTACTS) break;
    } else if (cur) {
      const i = line.indexOf(':');
      if (i < 0) continue;
      const key = line.slice(0, i).split(';')[0].toUpperCase().replace(/^ITEM\d+\./, '');
      const value = line.slice(i + 1).trim();
      if (key === 'FN') cur.name = value;
      else if (key === 'EMAIL') {
        const e = normalizeEmail(value);
        if (e) cur.emails.push(e);
      } else if (key === 'URL' || key === 'X-SOCIALPROFILE') cur.linkedin ??= linkedinSlug(value);
    }
  }
  return out;
}

const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);

async function inflateRaw(bytes, limit) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw new Error('Die Datei ist entpackt zu groß.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) (out.set(c, at), (at += c.length));
  return out;
}

// Minimaler ZIP-Leser: nur gespeicherte (0) und deflate-komprimierte (8) Einträge, nur die gewünschten Dateinamen
export async function readZipEntries(buffer, wanted, limit = 50 * 1024 * 1024) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i -= 1) {
    if (u32(view, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Das ist keine ZIP-Datei.');
  const count = u16(view, eocd + 10);
  let p = u32(view, eocd + 16);
  const out = {};
  for (let n = 0; n < count; n += 1) {
    if (p + 46 > bytes.length || u32(view, p) !== 0x02014b50) throw new Error('Die ZIP-Datei ist beschädigt.');
    const method = u16(view, p + 10);
    const compSize = u32(view, p + 20);
    const size = u32(view, p + 24);
    const nameLen = u16(view, p + 28);
    const extraLen = u16(view, p + 30);
    const commentLen = u16(view, p + 32);
    const localAt = u32(view, p + 42);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    const base = name.split('/').pop().toLowerCase();
    if (!wanted.includes(base) || name.endsWith('/')) continue;
    if (size > limit) throw new Error('Die Datei ist entpackt zu groß.');
    if (u32(view, localAt) !== 0x04034b50) throw new Error('Die ZIP-Datei ist beschädigt.');
    const dataAt = localAt + 30 + u16(view, localAt + 26) + u16(view, localAt + 28);
    const raw = bytes.subarray(dataAt, dataAt + compSize);
    if (method === 0) out[base] = new TextDecoder().decode(raw);
    else if (method === 8) out[base] = new TextDecoder().decode(await inflateRaw(raw, limit));
    else throw new Error('Diese ZIP-Datei ist anders gepackt, bitte die Datei „Connections.csv“ direkt wählen.');
  }
  return out;
}

// Datei (File oder Blob mit name) -> { contacts, source }. Wirft Error mit verständlichem Text.
export async function readContactFile(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error('Die Datei ist zu groß (höchstens 25 MB).');
  const name = String(file.name || '').toLowerCase();
  if (name.endsWith('.zip')) {
    const entries = await readZipEntries(await file.arrayBuffer(), ['connections.csv', 'contacts.csv']);
    const contacts = Object.values(entries).flatMap(contactsFromCsv);
    if (Object.keys(entries).length === 0) throw new Error('In der ZIP-Datei ist keine „Connections.csv“. Hast du die Daten mit „Verbindungen“ angefordert?');
    return { contacts: dedupe(contacts), source: 'LinkedIn' };
  }
  const text = await file.text();
  if (name.endsWith('.vcf') || /^BEGIN:VCARD/i.test(text.trimStart())) return { contacts: dedupe(contactsFromVcf(text)), source: 'vCard' };
  return { contacts: dedupe(contactsFromCsv(text)), source: 'CSV' };
}

// Gleiche Personen (gleiche Adresse oder Kennung) zusammenführen
export function dedupe(contacts) {
  const seen = new Set();
  const out = [];
  for (const c of contacts) {
    const keys = [...c.emails.map((e) => `e:${e}`), ...(c.linkedin ? [`l:${c.linkedin}`] : [])];
    if (keys.length === 0 || keys.every((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    out.push(c);
  }
  return out;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Kontakte -> Hashes für den Abgleich (keine Namen, keine Klartext-Adressen)
export async function hashContacts(contacts) {
  const seen = new Set();
  const out = [];
  for (const c of contacts) {
    for (const [k, v] of [...c.emails.map((e) => ['e', e]), ...(c.linkedin ? [['l', c.linkedin]] : [])]) {
      const id = `${k}:${v}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ k, h: await sha256Hex(v) });
    }
  }
  return out;
}

export const chunk = (list, size = MAX_HASHES) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
