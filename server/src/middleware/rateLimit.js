// Kleine Begrenzer im Arbeitsspeicher (Spec 2026-12-07-security-haertung, F2/F4).
// Ein Prozess, kein Konto: Zähler gehen beim Neustart verloren, das ist hier gewollt.
// Mit RATE_LIMIT=off (nur Tests und UI-Tests) sind sie abgeschaltet.
const off = () => process.env.RATE_LIMIT === 'off';

// IPv6-Adressen auf das /64-Netz kürzen: ein Anschluss bekommt meist ein ganzes /64 und könnte sonst je Anfrage die Adresse wechseln
function ipKey(ip) {
  const raw = String(ip || '');
  if (!raw.includes(':') || /^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(raw)) return raw.replace(/^::ffff:/i, '');
  const [head, tail = ''] = raw.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = raw.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return `${full.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

// Festes Zeitfenster je Schlüssel (Standard: IP)
function createLimiter({ windowMs, max, key = (req) => ipKey(req.ip), message = 'Zu viele Anfragen. Bitte später erneut versuchen.' }) {
  const buckets = new Map(); // Schlüssel -> { count, resetAt }
  let lastSweep = Date.now();

  function sweep(now) {
    if (now - lastSweep < windowMs && buckets.size < 10_000) return;
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    lastSweep = now;
  }

  const middleware = (req, res, next) => {
    if (off()) return next();
    const now = Date.now();
    sweep(now);
    const k = String(key(req));
    let bucket = buckets.get(k);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(k, bucket);
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      return res.status(429).json({ error: message });
    }
    next();
  };
  middleware.reset = () => buckets.clear();
  return middleware;
}

// Zählt nur Fehlversuche (z. B. falsche Anmeldung); Erfolg zählt nicht
function createFailureCounter({ windowMs, max }) {
  const buckets = new Map();
  const live = (k, now) => {
    const b = buckets.get(k);
    if (!b || b.resetAt <= now) {
      buckets.delete(k);
      return null;
    }
    return b;
  };
  return {
    isBlocked(k, now = Date.now()) {
      if (off()) return false;
      const b = live(String(k), now);
      return !!b && b.count >= max;
    },
    retryAfter(k, now = Date.now()) {
      const b = live(String(k), now);
      return b ? Math.max(1, Math.ceil((b.resetAt - now) / 1000)) : 0;
    },
    recordFailure(k, now = Date.now()) {
      if (off()) return;
      const key = String(k);
      let b = live(key, now);
      if (!b) {
        b = { count: 0, resetAt: now + windowMs };
        buckets.set(key, b);
      }
      b.count += 1;
      if (buckets.size > 10_000) for (const [bk, bv] of buckets) if (bv.resetAt <= now) buckets.delete(bk);
    },
    reset() {
      buckets.clear();
    },
  };
}

// Höchstens n gleichzeitige Läufe (z. B. Texterkennung); acquire() gibt eine release-Funktion oder null
function createConcurrencyGate(n) {
  let running = 0;
  return {
    acquire() {
      if (running >= n) return null;
      running += 1;
      let done = false;
      return () => {
        if (!done) {
          done = true;
          running -= 1;
        }
      };
    },
    get running() {
      return running;
    },
  };
}

module.exports = { ipKey, createLimiter, createFailureCounter, createConcurrencyGate };
