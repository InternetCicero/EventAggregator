import qrcode from 'qrcode-generator';

// QR-Code als Inline-SVG (kein Bild, keine Anfrage, passt zur Content-Security-Policy). Dunkel auf Weiß mit ruhiger Zone.
export default function QrCode({ text, label, size = 176 }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 3;
  let d = '';
  for (let r = 0; r < n; r += 1) {
    let c = 0;
    while (c < n) {
      if (!qr.isDark(r, c)) {
        c += 1;
        continue;
      }
      const start = c;
      while (c < n && qr.isDark(r, c)) c += 1;
      d += `M${start + quiet} ${r + quiet}h${c - start}v1h${-(c - start)}z`;
    }
  }
  const total = n + quiet * 2;
  return (
    <svg className="qr-code" role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${total} ${total}`} shapeRendering="crispEdges">
      <rect width={total} height={total} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
