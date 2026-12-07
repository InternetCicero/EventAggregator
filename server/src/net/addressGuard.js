// Welche IP-Adressen darf der Server bei fremden Abrufen (Link auslesen) ansprechen?
// Nur öffentliche. Alles andere (privat, lokal, reserviert, Multicast, Dokumentationsbereiche)
// ist gesperrt, auch wenn die IPv4-Adresse in IPv6 verpackt ist (::ffff:127.0.0.1, NAT64, 6to4).
const net = require('node:net');

const blocked = new net.BlockList();
const V4 = [
  ['0.0.0.0', 8], // "dieses Netz"
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // Carrier-Grade NAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // Link-Local, Cloud-Metadaten
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4], // Multicast
  ['240.0.0.0', 4], // reserviert, inkl. Broadcast
];
for (const [addr, prefix] of V4) blocked.addSubnet(addr, prefix, 'ipv4');
const V6 = [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7], // Unique Local
  ['fe80::', 10], // Link-Local
  ['ff00::', 8], // Multicast
  ['2001:db8::', 32], // Dokumentation
  ['100::', 64], // Discard
];
for (const [addr, prefix] of V6) blocked.addSubnet(addr, prefix, 'ipv6');

// IPv6-Text -> acht 16-Bit-Blöcke (oder null, wenn kein gültiges IPv6)
function expandIPv6(text) {
  let ip = String(text).split('%')[0];
  let tail = [];
  const dotted = ip.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    if (!net.isIPv4(dotted[1])) return null;
    const p = dotted[1].split('.').map(Number);
    tail = [(p[0] << 8) | p[1], (p[2] << 8) | p[3]];
    ip = ip.slice(0, -dotted[1].length) + '0:0';
  }
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const parse = (s) => (s === '' ? [] : s.split(':').map((h) => parseInt(h, 16)));
  const head = parse(halves[0]);
  const rest = halves.length === 2 ? parse(halves[1]) : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const blocks = halves.length === 2 ? [...head, ...Array(missing).fill(0), ...rest] : head;
  if (blocks.length !== 8 || blocks.some((b) => !Number.isInteger(b) || b < 0 || b > 0xffff)) return null;
  if (tail.length) {
    blocks[6] = tail[0];
    blocks[7] = tail[1];
  }
  return blocks;
}

const toV4 = (hi, lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;

// In IPv6 versteckte IPv4-Adresse (oder null)
function embeddedIPv4(blocks) {
  const [a, b, c, d, e, f, g, h] = blocks;
  if (a === 0 && b === 0 && c === 0 && d === 0 && e === 0 && (f === 0xffff || f === 0)) return toV4(g, h); // ::ffff:a.b.c.d, ::a.b.c.d
  if (a === 0x64 && b === 0xff9b && c === 0 && d === 0 && e === 0 && f === 0) return toV4(g, h); // NAT64
  if (a === 0x2002) return toV4(b, c); // 6to4
  return null;
}

function isPublicAddress(address) {
  const text = String(address || '').trim();
  if (net.isIPv4(text)) return !blocked.check(text, 'ipv4');
  if (net.isIPv6(text)) {
    const blocks = expandIPv6(text);
    if (!blocks) return false;
    const v4 = embeddedIPv4(blocks);
    if (v4 && blocked.check(v4, 'ipv4')) return false;
    return !blocked.check(text, 'ipv6');
  }
  return false; // alles, was keine IP ist, gilt als nicht öffentlich
}

module.exports = { isPublicAddress, expandIPv6 };
