// Sicherer Abruf fremder Seiten für "Link auslesen" (Spec 2026-12-07-security-haertung, F1).
// - nur http/https auf Port 80/443, keine Zugangsdaten in der Adresse
// - die Adressprüfung geschieht in derselben Namensauflösung, mit der verbunden wird
//   (kein getrenntes Vorab-Lookup: Schutz gegen DNS-Rebinding)
// - Weiterleitungen werden einzeln verfolgt und jedes Ziel neu geprüft
// - Zeit-, Größen- und Typlimit
const http = require('node:http');
const https = require('node:https');
const dns = require('node:dns');
const net = require('node:net');
const { isPublicAddress } = require('./addressGuard');

const NOT_ALLOWED = 'Diese Adresse ist nicht erlaubt';
const DEFAULTS = { timeoutMs: 10_000, maxBytes: 2 * 1024 * 1024, maxRedirects: 3 };
const ALLOWED_TYPES = ['text/html', 'application/xhtml+xml', 'application/ld+json'];

// Prüft Aufbau der Adresse (ohne Netzwerk). Wirft verständliche Fehler.
function parseTarget(rawUrl, { allowedPorts = ['80', '443'] } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Ungültige URL');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Nur http/https-URLs erlaubt');
  if (parsed.username || parsed.password) throw new Error(NOT_ALLOWED);
  if (parsed.port && !allowedPorts.includes(parsed.port)) throw new Error(NOT_ALLOWED);
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) throw new Error(NOT_ALLOWED);
  if (net.isIP(host) && !isPublicAddress(host)) throw new Error(NOT_ALLOWED);
  return parsed;
}

// lookup-Funktion für http(s).request: löst auf und lehnt ab, sobald EINE Adresse nicht öffentlich ist
function guardedLookup({ resolve = dns.lookup, isPublic = isPublicAddress } = {}) {
  return (hostname, options, callback) => {
    const cb = typeof options === 'function' ? options : callback;
    const opts = typeof options === 'function' ? {} : options || {};
    resolve(hostname, { ...opts, all: true }, (err, addresses) => {
      if (err) return cb(err);
      const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: net.isIP(addresses) }];
      if (!list.length || list.some((a) => !isPublic(a.address))) return cb(new Error(NOT_ALLOWED));
      if (opts.all) return cb(null, list);
      cb(null, list[0].address, list[0].family);
    });
  };
}

function requestOnce(url, { lookup, signal, maxBytes }) {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(
      url,
      {
        method: 'GET',
        lookup,
        agent: false,
        signal,
        headers: {
          'User-Agent': 'LaurenzEventVerteilerBot/1.0 (+local, non-commercial event listing)',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Encoding': 'identity', // keine Entpackungsbomben
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: res.headers.location });
        }
        if (status < 200 || status >= 300) {
          res.resume();
          return reject(new Error(`Seite konnte nicht geladen werden (HTTP ${status})`));
        }
        const type = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        if (type && !ALLOWED_TYPES.includes(type)) {
          res.resume();
          return reject(new Error('Die Adresse liefert keine Webseite'));
        }
        if (Number(res.headers['content-length']) > maxBytes) {
          res.destroy();
          return reject(new Error('Die Seite ist zu groß'));
        }
        const chunks = [];
        let size = 0;
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            return reject(new Error('Die Seite ist zu groß'));
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve({ html: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.end();
  });
}

async function safeFetchHtml(rawUrl, options = {}) {
  const { timeoutMs, maxBytes, maxRedirects } = { ...DEFAULTS, ...options };
  const lookup = options.lookup || guardedLookup({ resolve: options.resolve, isPublic: options.isPublic });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const parseOpts = { allowedPorts: options.allowedPorts };
    let current = parseTarget(rawUrl, parseOpts);
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const result = await requestOnce(current, { lookup, signal: controller.signal, maxBytes });
      if (result.html !== undefined) return { parsed: current, html: result.html };
      let next;
      try {
        next = new URL(result.redirect, current);
      } catch {
        throw new Error('Ungültige Weiterleitung');
      }
      current = parseTarget(next.toString(), parseOpts);
    }
    throw new Error('Zu viele Weiterleitungen');
  } catch (err) {
    if (controller.signal.aborted) throw new Error('Die Seite antwortet zu langsam');
    if (err && err.message === NOT_ALLOWED) throw err;
    if (err && /^(Ungültige|Nur http|Diese Adresse|Seite konnte|Die Seite|Die Adresse|Zu viele)/.test(err.message)) throw err;
    throw new Error('Seite konnte nicht abgerufen werden');
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { safeFetchHtml, parseTarget, guardedLookup, NOT_ALLOWED };
