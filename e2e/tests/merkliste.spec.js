const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow, expectNoElementOverflow } = require('./helpers');

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const LONG = 'Überlanger Merklisten-Titel ' + 'Wort'.repeat(40);
const EVENTS = [
  { id: 21, title: 'Alpha Abend', category: 'Networking', format: 'onsite', start_date: `${day(3)}T18:30`, location: 'Berlin', url: 'https://example.com/a', source: 'HHL', tags: ['consulting'] },
  { id: 22, title: 'Beta Workshop', category: 'Workshop & Case Study', format: 'online', start_date: `${day(5)}T00:00`, location: 'online via Zoom', source: 'manual', tags: [] },
  { id: 23, title: LONG, category: 'Sonstiges', format: 'onsite', start_date: `${day(7)}T10:00`, location: 'Köln', source: 'manual', tags: [] },
];
const MARKER = 'GEHEIM-MERKER-4711';

let requests;
test.beforeEach(async ({ page }) => {
  requests = [];
  page.on('request', (r) => requests.push({ url: r.url(), body: r.postData() || '' }));
  await page.route(/\/api\/events(\?.*)?$/, (route) => route.fulfill({ json: EVENTS }));
});

const star = (page, title) => page.getByRole('button', { name: new RegExp(`^Merken: ${title}`) });
// Der Zähler steht am Menüpunkt "Ich"; die Merkliste ist ein Reiter in diesem Bereich
const tab = (page) => page.locator('.app-nav a', { hasText: 'Ich' });
const openList = async (page) => {
  await tab(page).click();
  await page.locator('.section-tab', { hasText: 'Merkliste' }).click();
};

test('Stern merkt und entmerkt, Reiter zählt, Zustand überlebt Neuladen (AC-8, AC-9)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/');
  await expect(tab(page)).toHaveText('Ich');
  await star(page, 'Alpha Abend').click();
  await expect(star(page, 'Alpha Abend')).toHaveAttribute('aria-pressed', 'true');
  await expect(tab(page)).toContainText('(1)');
  await star(page, 'Beta Workshop').click();
  await expect(tab(page)).toContainText('(2)');

  await page.reload();
  await expect(star(page, 'Alpha Abend')).toHaveAttribute('aria-pressed', 'true');
  await expect(tab(page)).toContainText('(2)');

  await star(page, 'Alpha Abend').click();
  await expect(star(page, 'Alpha Abend')).toHaveAttribute('aria-pressed', 'false');
  await expect(tab(page)).toContainText('(1)');
  expectClean(problems);
});

test('Merkliste zeigt gemerkte Events nach Datum, Entfernen und Kalender für alle (AC-9)', async ({ page }) => {
  await page.goto('/');
  await star(page, 'Beta Workshop').click();
  await star(page, 'Alpha Abend').click();
  await openList(page);
  await expect(page).toHaveURL(/\/merkliste$/);
  await expect(page.getByRole('heading', { name: 'Merkliste' })).toBeVisible();
  await expect(page.locator('.event-card-title')).toHaveText(['Alpha Abend', 'Beta Workshop']); // nach Datum sortiert

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Alle in Kalender \(2\)/ }).click()]);
  expect(download.suggestedFilename()).toBe('student-hub-events.ics');
  const text = fs.readFileSync(await download.path(), 'utf8');
  expect((text.match(/BEGIN:VEVENT/g) || []).length).toBe(2);
  expect(text).toContain('UID:event-21@student.laurenz-polanski.de');
  expect(text).toContain('UID:event-22@student.laurenz-polanski.de');

  await star(page, 'Alpha Abend').click();
  await expect(page.locator('.event-card-title')).toHaveText(['Beta Workshop']);
  await page.getByRole('button', { name: 'Alle entfernen' }).click();
  await page.getByRole('button', { name: 'Wirklich alle entfernen' }).click();
  await expect(page.getByText('Noch nichts gemerkt.')).toBeVisible();
  await expect(tab(page)).toHaveText('Ich');
});

test('Zweiter Tab sieht Änderungen sofort (AC-8)', async ({ page, context }) => {
  await page.goto('/');
  const other = await context.newPage();
  await other.route(/\/api\/events(\?.*)?$/, (route) => route.fulfill({ json: EVENTS }));
  await other.goto('/');
  await star(page, 'Alpha Abend').click();
  await expect(tab(other)).toContainText('(1)');
  await expect(other.getByRole('button', { name: /^Merken: Alpha Abend/ })).toHaveAttribute('aria-pressed', 'true');
});

test('Event, das nicht mehr geladen wird, bleibt mit Hinweis; Vergangenes wird nach 14 Tagen entfernt (AC-10)', async ({ page }) => {
  const saved = (id, title, start, end = null) => ({ id, title, category: 'Networking', start_date: start, end_date: end, location: 'Berlin', source: 'manual', description: '', savedAt: day(-1) });
  await page.addInitScript((items) => {
    if (!localStorage.getItem('studenthub.saved')) localStorage.setItem('studenthub.saved', JSON.stringify({ version: 1, items }));
  }, [
    saved(21, 'Alpha Abend', `${day(3)}T18:30`),
    saved(500, 'Verschwundenes Event', `${day(4)}T10:00`),
    saved(501, 'Gestern gewesen', `${day(-1)}T10:00`),
    saved(502, 'Vor 20 Tagen', `${day(-20)}T10:00`),
  ]);
  await page.goto('/merkliste');
  await expect(page.locator('.event-card-title')).toHaveText(['Alpha Abend', 'Verschwundenes Event', 'Gestern gewesen']);
  await expect(page.locator('.event-card', { hasText: 'Verschwundenes Event' })).toContainText('Nicht mehr in der Event-Liste');
  await expect(page.locator('.event-card', { hasText: 'Gestern gewesen' })).toContainText('Schon vorbei');
  await expect(page.getByRole('heading', { name: /Vergangen \(1\)/ })).toBeVisible();
  // endgültig aus dem Speicher entfernt
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('studenthub.saved')).items.map((i) => i.id))).toEqual([21, 500, 501]);
});

test('Volle Liste: verständlicher Hinweis statt Fehler (AC-10)', async ({ page }) => {
  const items = Array.from({ length: 200 }, (_, i) => ({ id: 1000 + i, title: `Voll ${i}`, category: 'Networking', start_date: `${day(10)}T10:00`, source: 'manual', savedAt: day(0) }));
  await page.addInitScript((list) => {
    if (!localStorage.getItem('studenthub.saved')) localStorage.setItem('studenthub.saved', JSON.stringify({ version: 1, items: list }));
  }, items);
  await page.goto('/');
  await star(page, 'Alpha Abend').click();
  await expect(page.getByRole('status')).toContainText('Die Merkliste ist voll (200 Events)');
  await expect(star(page, 'Alpha Abend')).toHaveAttribute('aria-pressed', 'false');
});

test('Gesperrter Speicher: Hinweis, Seite bleibt benutzbar (AC-11)', async ({ page }) => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('gesperrt'); } });
  });
  await page.goto('/');
  await star(page, 'Alpha Abend').click();
  await expect(page.getByRole('status')).toContainText('Browser-Speicher ist gesperrt');
  await expect(star(page, 'Alpha Abend')).toHaveAttribute('aria-pressed', 'true'); // gilt bis zum Schließen
  await expect(page.locator('.event-card')).toHaveCount(3);
  expect(problems).toEqual([]);
});

test('Nichts Gemerktes geht an den Server (AC-8)', async ({ page }) => {
  EVENTS.push({ id: 24, title: `Marker ${MARKER}`, category: 'Sonstiges', format: 'onsite', start_date: `${day(9)}T10:00`, location: 'Köln', source: 'manual', tags: [] });
  try {
    await page.goto('/');
    await star(page, `Marker ${MARKER}`).click();
    await openList(page);
    await expect(page).toHaveURL(/\/merkliste$/);
    await expect(page.locator('.event-card-title')).toHaveText([`Marker ${MARKER}`]);
    const leaked = requests.filter((r) => r.url.includes(MARKER) || r.body.includes(MARKER));
    expect(leaked).toEqual([]);
    expect(requests.filter((r) => !new URL(r.url).hostname.startsWith('localhost'))).toEqual([]);
  } finally {
    EVENTS.pop();
  }
});

test('Aktionsleiste neben der Quelle, Touch-Ziele 44 px, nichts läuft über (AC-17)', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('.event-card', { hasText: LONG.slice(0, 20) });
  const footer = card.locator('.event-card-footer');
  const source = await footer.locator('.event-card-source').boundingBox();
  const actions = await footer.locator('.event-card-actions').boundingBox();
  expect(actions.x, 'Aktionen rechts neben der Quelle').toBeGreaterThan(source.x + 20);
  expect(Math.abs(actions.y + actions.height / 2 - (source.y + source.height / 2)), 'gleiche Höhe').toBeLessThan(30);
  for (const b of await footer.locator('button').all()) {
    const r = await b.boundingBox();
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
  }
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.event-card');
  await page.goto('/merkliste');
  await expectNoPageOverflow(page);
});
