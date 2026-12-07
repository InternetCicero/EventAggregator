const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow, expectNoElementOverflow } = require('./helpers');

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const LONG = 'Überlanger Titel, mit Komma; Semikolon ' + 'Wort'.repeat(40);
const EVENTS = [
  { id: 11, title: 'Case Night', category: 'Workshop & Case Study', format: 'onsite', start_date: `${day(3)}T18:30`, location: 'Frankfurt', url: 'https://example.com/case', source: 'HHL', tags: [] },
  { id: 12, title: 'Tag der offenen Tür', category: 'Sonstiges', format: 'onsite', start_date: `${day(4)}T00:00`, end_date: `${day(5)}T00:00`, location: 'München', source: 'manual', tags: [] },
  { id: 13, title: LONG, category: 'Networking', format: 'onsite', start_date: `${day(6)}T10:00`, location: 'Köln', description: 'Ä'.repeat(900), source: 'manual', tags: [] },
  { id: 14, title: 'Ohne Datum', category: 'Sonstiges', start_date: 'unbekannt', source: 'manual', tags: [] },
];

let requests;
test.beforeEach(async ({ page }) => {
  requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.route(/\/api\/events(\?.*)?$/, (route) => route.fulfill({ json: EVENTS }));
});

const card = (page, title) => page.locator('.event-card').filter({ has: page.getByText(title, { exact: false }) }).first();

async function readIcs(page, title) {
  const [download] = await Promise.all([page.waitForEvent('download'), card(page, title).getByRole('button', { name: /In Kalender/ }).click()]);
  return { name: download.suggestedFilename(), text: fs.readFileSync(await download.path(), 'utf8') };
}

test('In Kalender: Termin mit Uhrzeit, Datei ohne Serveranfrage (AC-12, AC-13, AC-16)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/');
  await expect(page.locator('.event-card')).toHaveCount(4);
  const before = requests.length;
  const { name, text } = await readIcs(page, 'Case Night');
  expect(name).toBe('case-night.ics');
  const d = day(3).replaceAll('-', '');
  expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
  expect(text).toContain('UID:event-11@student.laurenz-polanski.de');
  expect(text).toContain(`DTSTART:${d}T183000`);
  expect(text).toContain(`DTEND:${d}T203000`);
  expect(text).toContain('SUMMARY:Case Night');
  expect(text).toContain('LOCATION:Frankfurt');
  expect(text).toContain('URL:https://example.com/case');
  expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
  // der Download selbst löst keine Anfrage aus
  // (die eigene Besucherstatistik meldet unabhängig davon Pings)
  expect(requests.slice(before).filter((u) => !u.startsWith('blob:') && !u.includes('/api/stats/'))).toEqual([]);
  expectClean(problems);
});

test('In Kalender: ohne Uhrzeit mehrtägig als Ganztagstermin (AC-13)', async ({ page }) => {
  await page.goto('/');
  const { text } = await readIcs(page, 'Tag der offenen');
  expect(text).toContain(`DTSTART;VALUE=DATE:${day(4).replaceAll('-', '')}`);
  const end = new Date(`${day(5)}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  expect(text).toContain(`DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replaceAll('-', '')}`);
});

test('In Kalender: Sonderzeichen maskiert, Zeilen höchstens 75 Bytes (AC-15)', async ({ page }) => {
  await page.goto('/');
  const { text } = await readIcs(page, 'Überlanger Titel');
  expect(text).toContain('SUMMARY:Überlanger Titel\\, mit Komma\\; Semikolon');
  for (const line of text.split('\r\n')) expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
});

test('Ohne gültiges Datum kein Kalenderknopf; Karten laufen nicht über (AC-17)', async ({ page }) => {
  await page.goto('/');
  await expect(card(page, 'Ohne Datum').getByRole('button', { name: /In Kalender/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /In Kalender/ })).toHaveCount(3);
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.event-card');
  const box = await page.getByRole('button', { name: /In Kalender/ }).first().boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(36);
});
