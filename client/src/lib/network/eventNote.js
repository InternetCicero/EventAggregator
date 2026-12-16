// Vorbelegung der Herkunftsnotiz für einen Event-Code: das Event, bei dem man zugesagt hat oder war und das heute (±1 Tag) stattfindet.
const MAX = 60;

export function eventNote(items, now = new Date()) {
  const day = 86_400_000;
  let best = null;
  for (const it of items || []) {
    if (!it || typeof it.title !== 'string' || !it.start) continue;
    const t = new Date(it.start).getTime();
    if (Number.isNaN(t)) continue;
    const dist = Math.abs(t - now.getTime());
    if (dist > day * 1.5) continue;
    if (!best || dist < best.dist) best = { dist, it, t };
  }
  if (!best) return '';
  const d = new Date(best.t);
  const date = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`;
  const suffix = `, ${date}`;
  const title = Array.from(best.it.title.trim());
  const room = MAX - suffix.length;
  return (title.length > room ? `${title.slice(0, room - 1).join('')}…` : title.join('')) + suffix;
}
