// Sicherheitsprotokoll (Spec 2026-12-08-konten, AC-12): keine Codes, keine Klartext-Adressen, IP nur gekürzt.
const db = require('../db/index');

function expandV6(ip) {
  const [head, tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const missing = ip.includes('::') ? 8 - h.length - t.length : 0;
  return [...h, ...Array(Math.max(0, missing)).fill('0'), ...t];
}
// IPv4 auf /24, IPv6 auf /48
function truncIp(ip) {
  const raw = String(ip || '');
  const mapped = raw.match(/^::ffff:(\d+\.\d+\.\d+)\.\d+$/i);
  if (mapped) return `${mapped[1]}.0`;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(raw)) return `${raw.split('.').slice(0, 3).join('.')}.0`;
  if (raw.includes(':')) return `${expandV6(raw).slice(0, 3).join(':')}::`;
  return null;
}

const insert = db.prepare('INSERT INTO security_log (at, kind, user_id, ip_trunc, detail) VALUES (?, ?, ?, ?, ?)');
function logSecurity(kind, { userId = null, ip = null, detail = null, now = Date.now() } = {}) {
  insert.run(now, kind, userId, truncIp(ip), detail ? String(detail).slice(0, 200) : null);
}

module.exports = { logSecurity, truncIp };
