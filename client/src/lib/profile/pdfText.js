// Text aus einem PDF lesen, ganz im Browser (Spec 2026-12-11-profil-v2, 6.1). pdfjs-dist und sein Worker werden
// erst hier nachgeladen (eigene Dateien, nicht in der Startseite). Es wird nur Text gelesen, nichts gezeichnet.
import { MAX_CV_CHARS } from './cvParse.js';
import { MAX_PDF_BYTES, MAX_PDF_PAGES, PdfError } from './pdfErrors.js';

const READ_TIMEOUT_MS = 20000;

// Textstücke einer Seite zu Zeilen zusammensetzen: neue Zeile bei Zeilenwechsel, Lücke bei Spaltenabstand
export function itemsToText(items) {
  let text = '';
  let lastY = null;
  let lastEnd = null;
  for (const item of items) {
    if (typeof item?.str !== 'string') continue;
    const [, , , , x, y] = item.transform ?? [];
    if (lastY !== null && Math.abs(y - lastY) > 2) {
      text += '\n';
      lastEnd = null;
    } else if (lastEnd !== null && x - lastEnd > 8) {
      text += '  ';
    } else if (lastEnd !== null && item.str && !text.endsWith(' ') && !item.str.startsWith(' ')) {
      text += ' ';
    }
    text += item.str;
    lastY = y;
    lastEnd = x + (item.width ?? 0);
    if (item.hasEOL) {
      text += '\n';
      lastY = null;
      lastEnd = null;
    }
  }
  return text;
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
