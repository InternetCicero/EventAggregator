// Grenzen und Fehlertexte für das PDF-Auslesen. Eigene kleine Datei, damit die Oberfläche sie nutzen kann,
// ohne pdfjs zu laden (pdfText.js und pdfjs kommen erst beim Auslesen).
export const MAX_PDF_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_PAGES = 10;

export class PdfError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // too-big | not-pdf | too-many-pages | no-text | failed
  }
}

export const PDF_MESSAGES = {
  'too-big': 'Die Datei ist größer als 5 MB. Bitte kopiere den Text stattdessen in das Textfeld.',
  'not-pdf': 'Das ist keine PDF-Datei. Bitte wähle ein PDF oder füge den Text ein.',
  'too-many-pages': 'Das PDF hat mehr als 10 Seiten. Bitte füge stattdessen den Text deines CVs ein.',
  'no-text': 'Kein Text gefunden. Vermutlich ist das PDF ein Scan. Bitte füge den Text ein.',
  failed: 'Das PDF konnte nicht gelesen werden. Bitte füge den Text ein.',
};
