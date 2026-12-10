// E-Mail-Versand (Spec 2026-12-08-konten, B6, B13): nur feste Vorlagen, Versand im Hintergrund nach der Antwort,
// Wiederholung bei Fehlern, Obergrenze je Stunde. Fehler stehen im Protokoll, aber nie mit Adresse oder Code.
const nodemailer = require('nodemailer');
const { logSecurity } = require('../auth/securityLog');

const HOUR = 3_600_000;
const state = { override: null, real: null, pending: new Set(), sent: [], capLoggedAt: 0, retryDelays: [2_000, 10_000, 60_000], cap: 90 }; // manitu erlaubt etwa 100 Mails pro Stunde; darunter bleiben

function transport() {
  if (state.override) return state.override;
  if (!state.real) {
    const port = Number(process.env.SMTP_PORT);
    state.real = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  return state.real;
}

function underCap(now) {
  state.sent = state.sent.filter((t) => now - t < HOUR);
  return state.sent.length < state.cap;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms).unref());

// Legt den Versand in die Warteschlange und kehrt sofort zurück (Antwortzeit hängt nicht vom Mailserver ab)
// Gibt zurück, ob die Mail angenommen wurde (false bei Obergrenze)
function enqueue(message, now = Date.now()) {
  if (!underCap(now)) {
    if (now - state.capLoggedAt > HOUR) {
      state.capLoggedAt = now;
      logSecurity('mail_cap_reached', { detail: `mehr als ${state.cap} Mails pro Stunde` });
    }
    return false;
  }
  state.sent.push(now);
  const task = (async () => {
    await new Promise((r) => setImmediate(r)); // Versand erst nach der Antwort, damit die Antwortzeit nicht vom Mailserver abhängt
    for (let attempt = 0; attempt <= state.retryDelays.length; attempt++) {
      try {
        await transport().sendMail({ from: process.env.MAIL_FROM, ...message });
        return;
      } catch (err) {
        // Nur Fehlercodes: Meldungen von Mailservern enthalten oft die Empfängeradresse
        logSecurity('mail_failed', { detail: `Versuch ${attempt + 1}: ${String(err && (err.code || err.responseCode) || 'Fehler').slice(0, 40)}` });
        if (attempt < state.retryDelays.length) await wait(state.retryDelays[attempt]);
      }
    }
  })();
  state.pending.add(task);
  task.finally(() => state.pending.delete(task));
  return true;
}

function sendLoginCode(to, code, purpose) {
  const intro = purpose === 'register' ? 'Willkommen beim Student Hub! Mit diesem Code bestätigen Sie Ihre E-Mail-Adresse:' : 'Mit diesem Code melden Sie sich beim Student Hub an:';
  return enqueue({
    to,
    subject: 'Ihr Code für Student Hub',
    text: [
      intro,
      '',
      `    ${code}`,
      '',
      'Der Code gilt 10 Minuten und nur einmal. Geben Sie ihn im selben Browser ein, in dem Sie ihn angefordert haben.',
      'Wir fragen niemals per Chat, Telefon oder Nachricht nach diesem Code. Geben Sie ihn an niemanden weiter.',
      '',
      'Wenn Sie diesen Code nicht angefordert haben, können Sie diese Nachricht ignorieren.',
    ].join('\n'),
  });
}

function sendInactivityWarning(to, deleteAfterDays = 30) {
  return enqueue({
    to,
    subject: 'Ihr Konto beim Student Hub wird bald gelöscht',
    text: [
      `Sie haben sich seit längerer Zeit nicht mehr beim Student Hub angemeldet. Ihr Konto wird in etwa ${deleteAfterDays} Tagen gelöscht, einschließlich gespeicherter Merkliste und Profil.`,
      '',
      'Wenn Sie es behalten möchten, melden Sie sich einfach einmal an.',
    ].join('\n'),
  });
}

// Für Tests: Versand ersetzen, auf alle laufenden Sendungen warten, Zähler zurücksetzen
const setTransport = (t) => {
  state.override = t;
};
const idle = async () => {
  while (state.pending.size) await Promise.allSettled(state.pending);
};
const configureForTests = ({ retryDelays, cap } = {}) => {
  if (retryDelays) state.retryDelays = retryDelays;
  if (cap) state.cap = cap;
  state.sent = [];
  state.capLoggedAt = 0;
};

module.exports = { sendLoginCode, sendInactivityWarning, setTransport, idle, configureForTests };
