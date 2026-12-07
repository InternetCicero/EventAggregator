// Links aus Daten (Einreichungen, Scraper, Admin) nur rendern, wenn sie http(s) sind
// (Spec 2026-12-07-security-haertung, F5: zweite Schicht nach der Prüfung im Server).
export function httpHref(value) {
  if (!value) return undefined;
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

// Wie httpHref, erlaubt zusätzlich mailto: (Bewerbung per E-Mail)
export function httpOrMailHref(value) {
  if (!value) return undefined;
  if (/^mailto:[^\s]+$/i.test(value)) return value;
  return httpHref(value);
}
