// Bilddateien an den ersten Bytes erkennen (nicht am vom Absender behaupteten Typ) und die
// Abmessungen aus dem Dateikopf lesen, bevor die Texterkennung sie dekodiert.
const MAX_PIXELS = 25_000_000;
const MAX_BYTES = 5 * 1024 * 1024;

function pngInfo(b) {
  if (b.length < 24 || b.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { type: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

function jpegInfo(b) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { type: 'jpeg', height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    }
    if (len < 2) return null;
    i += 2 + len;
  }
  return null;
}

function webpInfo(b) {
  if (b.length < 30) return null;
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return { type: 'webp', width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { type: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') return { type: 'webp', width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  return null;
}

// Gibt { type, width, height } zurück oder wirft einen verständlichen Fehler
function inspectImage(buffer) {
  const b = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  if (b.length > MAX_BYTES) throw new Error('Das Bild ist zu groß (höchstens 5 MB)');
  let info = null;
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) info = pngInfo(b);
  else if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) info = jpegInfo(b);
  else if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') info = webpInfo(b);
  if (!info || !info.width || !info.height) throw new Error('Nur PNG-, JPEG- und WebP-Bilder sind erlaubt');
  if (info.width * info.height > MAX_PIXELS) throw new Error('Das Bild hat zu viele Pixel (höchstens 25 Megapixel)');
  return info;
}

module.exports = { inspectImage, MAX_BYTES, MAX_PIXELS };
