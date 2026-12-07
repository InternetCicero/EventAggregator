const { createWorker } = require('tesseract.js');

const OCR_TIMEOUT_MS = 30_000;
let workerPromise = null;

function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker(['eng', 'deu']).catch((err) => {
      workerPromise = null; // allow retry on next call
      throw err;
    });
  }
  return workerPromise;
}

// Läuft die Erkennung zu lange, wird der Worker beendet und beim nächsten Mal neu gestartet
async function extractTextFromImage(buffer, { timeoutMs = OCR_TIMEOUT_MS } = {}) {
  const worker = await getWorker();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      workerPromise = null;
      worker.terminate().catch(() => {});
      reject(new Error('Die Texterkennung hat zu lange gedauert'));
    }, timeoutMs);
  });
  try {
    const { data } = await Promise.race([worker.recognize(buffer), timeout]);
    return data.text.trim();
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { extractTextFromImage };
