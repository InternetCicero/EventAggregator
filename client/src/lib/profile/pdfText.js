// Text aus einem PDF lesen, ganz im Browser (Spec 2026-12-11-profil-v2, 6.1). pdfjs-dist und sein Worker werden
// erst hier nachgeladen (eigene Dateien, nicht in der Startseite). Es wird nur Text gelesen, nichts gezeichnet.
import { MAX_CV_CHARS } from './cvParse.js';
import { MAX_PDF_BYTES, MAX_PDF_PAGES, PdfError } from './pdfErrors.js';

const READ_TIMEOUT_MS = 20000;

// Zeilen-Hinweis für Überschriften: Das Zeichen vor einer Zeile sagt dem Parser, dass sie größer gesetzt war als der Fließtext
export const HEADING_HINT = '\u0001';

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
};

// Aus Textstücken (mit Position) Zeilen bauen: gleiche Höhe = eine Zeile, Lücke zwischen Spalten = zwei Leerzeichen
function buildLines(parts, bodyHeight) {
  const sorted = [...parts].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const p of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - p.y) <= 2) last.parts.push(p);
    else lines.push({ y: p.y, parts: [p] });
  }
  return lines.map((line) => {
    line.parts.sort((a, b) => a.x - b.x);
    let text = '';
    let lastEnd = null;
    for (const p of line.parts) {
      if (lastEnd !== null && p.x - lastEnd > 8) text += '   '; // drei Leerzeichen: Spaltenabstand, bleibt bei der Bereinigung erhalten
      else if (lastEnd !== null && p.str && !text.endsWith(' ') && !p.str.startsWith(' ')) text += ' ';
      text += p.str;
      lastEnd = p.x + p.w;
    }
    text = text.trimEnd();
    const height = line.parts.reduce((m, p) => Math.max(m, p.h), 0);
    const words = text.trim().split(/\s+/).length;
    const big = bodyHeight > 0 && height >= bodyHeight * 1.18 && words <= 5 && text.length <= 40;
    return big ? HEADING_HINT + text : text;
  });
}

// Eine Lücke von oben bis unten, in der kein Text steht, trennt zwei Spalten. Eine Tabelle mit Datumsspalte links
// (Zeitraum | Beschreibung) bleibt dagegen Zeile für Zeile zusammen.
function findGutter(parts) {
  if (parts.length < 8) return null;
  let left = Infinity;
  let right = -Infinity;
  for (const p of parts) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x + p.w);
  }
  const span = right - left;
  if (span <= 0) return null;
  const narrow = parts.filter((p) => p.w < span * 0.5).sort((a, b) => a.x - b.x);
  let edge = -Infinity;
  let best = null;
  for (const p of narrow) {
    if (edge !== -Infinity && p.x - edge >= 14 && (!best || p.x - edge > best.width)) best = { from: edge, to: p.x, width: p.x - edge };
    edge = Math.max(edge, p.x + p.w);
  }
  if (!best) return null;
  const mid = (best.from + best.to) / 2;
  const leftParts = narrow.filter((p) => p.x + p.w <= mid);
  const rightParts = narrow.filter((p) => p.x >= mid);
  if (leftParts.length < narrow.length * 0.15 || rightParts.length < narrow.length * 0.15) return null;
  // Eine Seite aus lauter kurzen Daten oder Orten ("Okt. 2024 - heute", "München, Deutschland") ist keine Textspalte,
  // sondern die Randspalte einer Tabelle: Zeile für Zeile zusammenlassen
  const annotation = (list) => {
    const lines = buildLines(list, 0).filter(Boolean);
    const hits = lines.filter((l) => l.length <= 28 && (/\d{4}|heute|present|seit\b/i.test(l) || /^[\p{L} .'-]+, [\p{L} .'-]+$/u.test(l))).length;
    return lines.length > 0 && hits / lines.length >= 0.75;
  };
  if (annotation(leftParts) || annotation(rightParts)) return null;
  return mid;
}

// Textstücke einer Seite zu Zeilen zusammensetzen (Spec 6.1). Zwei Spalten werden nacheinander gelesen (erst links,
// dann rechts); größer gesetzte kurze Zeilen bekommen den Überschrift-Hinweis.
export function itemsToText(items) {
  const parts = [];
  for (const item of items ?? []) {
    if (typeof item?.str !== 'string' || !item.str) continue;
    const [, , , d, x, y] = item.transform ?? [];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    parts.push({ str: item.str, x, y, w: Number.isFinite(item.width) ? item.width : 0, h: Math.abs(Number.isFinite(item.height) && item.height ? item.height : d ?? 0) });
  }
  const bodyHeight = median(parts.filter((p) => p.str.trim().length >= 3 && p.h > 0).map((p) => p.h));
  const gutter = findGutter(parts);
  const streams = gutter === null ? [parts] : [parts.filter((p) => p.x < gutter), parts.filter((p) => p.x >= gutter)];
  return streams.map((stream) => buildLines(stream, bodyHeight).filter((l) => l.trim()).join('\n')).join('\n');
}

async function withTimeout(promise, onTimeout) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      onTimeout?.();
      reject(new PdfError('failed', 'Zeitüberschreitung'));
    }, READ_TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function readPdfText(file) {
  if (!file || file.size > MAX_PDF_BYTES) throw new PdfError('too-big');
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Kennung "%PDF-" in den ersten Bytes, sonst gar nicht erst an den PDF-Leser geben
  const head = String.fromCharCode(...bytes.slice(0, 1024));
  if (!head.includes('%PDF-')) throw new PdfError('not-pdf');

  let task;
  let worker;
  try {
    const [pdfjs, { default: PdfWorker }] = await Promise.all([
      import('pdfjs-dist/build/pdf.min.mjs'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?worker'), // Vite legt den Worker als eigene .js-Datei auf der eigenen Domain ab
    ]);
    worker = new PdfWorker();
    pdfjs.GlobalWorkerOptions.workerPort = worker;
    task = pdfjs.getDocument({
      data: bytes,
      isEvalSupported: false, // Schutz gegen Codeausführung aus dem PDF (CVE-2024-4367)
      enableXfa: false,
      disableFontFace: true,
      useSystemFonts: false,
      verbosity: 0,
    });
    // Ein Zeitlimit für das ganze Auslesen, nicht je Schritt
    const readAll = async () => {
      const doc = await task.promise;
      if (doc.numPages > MAX_PDF_PAGES) throw new PdfError('too-many-pages');
      let text = '';
      for (let n = 1; n <= doc.numPages && text.length <= MAX_CV_CHARS; n++) {
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        text += `${itemsToText(content.items)}\n`;
        page.cleanup?.();
      }
      if (!text.replace(/\s/g, '')) throw new PdfError('no-text');
      return text.slice(0, MAX_CV_CHARS);
    };
    return await withTimeout(readAll(), () => {
      task.destroy();
      worker.terminate();
    });
  } catch (err) {
    if (err instanceof PdfError) throw err;
    throw new PdfError('failed', String(err?.message ?? err));
  } finally {
    task?.destroy?.();
    worker?.terminate();
  }
}
