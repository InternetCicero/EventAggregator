const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow, expectNoElementOverflow } = require('./helpers');

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const ev = (id, title, location, extra = {}) => ({
  id,
  title,
  category: 'Networking',
  format: 'onsite',
  start_date: `${day(id)}T18:00`,
  location,
  source: 'manual',
  tags: [],
  ...extra,
});
const LONG = 'Konferenzzentrum' + 'sehrlang'.repeat(12);
const EVENTS = [
  ev(1, 'Berlin eins', 'Berlin, DE', { tags: ['consulting'] }),
  ev(2, 'Berlin zwei', 'Berlin'),
  ev(3, 'Muenchen', 'Munich, DE', { tags: ['consulting'] }),
  ev(4, 'Zoom', 'online via Zoom', { format: 'online' }),
  ev(5, 'Irgendwo', LONG),
];

let external;
let tileRequests;
test.beforeEach(async ({ page }) => {
  external = [];
  tileRequests = [];
  page.on('request', (r) => {
    const { hostname } = new URL(r.url());
    if (hostname && hostname !== 'localhost') external.push(r.url());
  });
  await page.route(/\/api\/events(\?.*)?$/, (route) => route.fulfill({ json: EVENTS }));
  // Kartenbilder werden nachgebildet: im CI geht keine Anfrage an OpenStreetMap
  await page.route('https://tile.openstreetmap.org/**', (route) => {
    tileRequests.push(route.request());
    return route.fulfill({ contentType: 'image/png', body: PNG });
  });
});

const city = (page, name) => page.locator('.city-list').getByRole('button', { name: new RegExp(`^${name}`) });

test('Ohne Einwilligung: keine fremden Anfragen, Städteliste nutzbar (AC-3, AC-8, AC-9)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/');
  await page.locator('.map-toggle').click();
  await expect(page.getByRole('button', { name: 'Karte laden' })).toBeVisible();
  await expect(city(page, 'Berlin')).toContainText('2');
  await city(page, 'Berlin').click();
  await expect(page.locator('.map-selection .event-card')).toHaveCount(2);
  await page.getByRole('button', { name: '1 online' }).click();
  await expect(page.locator('.map-selection .event-card-title')).toHaveText(['Zoom']);
  await page.getByRole('button', { name: '1 ohne zuordenbaren Ort' }).click();
  await expect(page.locator('.map-selection .event-card-title')).toHaveText(['Irgendwo']);
  await page.waitForLoadState('networkidle');
  expect(external, external.join('\n')).toEqual([]);
  expectClean(problems);
});

test('Einwilligung ohne Merken: Karte lädt, Quellenangabe, Referrer nur Domain, nach Neuladen weg (AC-4 bis AC-6)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/?ansicht=karte&tag=consulting');
  expect(tileRequests.length).toBe(0);
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.locator('.map-marker')).toHaveCount(2);
  await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenStreetMap');
  await expect.poll(() => tileRequests.length).toBeGreaterThan(0);
  const referer = (await tileRequests[0].allHeaders()).referer;
  expect(referer).toBe(new URL('/', page.url()).href);
  // Punkte sind groß genug für den Finger
  const box = await page.locator('.map-marker').first().boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(32);
  const zoomOf = (r) => Number(new URL(r.url()).pathname.split('/')[1]);
  expect(Math.max(...tileRequests.map(zoomOf))).toBeLessThan(10); // Übersicht auf DACH
  await page.getByTitle('Berlin: 1 Event').click();
  await expect(page.locator('.map-selection .event-card-title')).toHaveText(['Berlin eins']);
  // Klick auf die Zahl zoomt auf Stadtebene hinein
  await expect.poll(() => Math.max(...tileRequests.map(zoomOf))).toBeGreaterThanOrEqual(11);
  expectClean(problems);

  await page.reload();
  await expect(page.getByRole('button', { name: 'Karte laden' })).toBeVisible();
});

test('Wahl merken und widerrufen (AC-4)', async ({ page }) => {
  await page.goto('/?ansicht=karte');
  await page.getByLabel('Wahl merken').check();
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.locator('.map-marker').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.map-marker').first()).toBeVisible();

  await page.getByRole('button', { name: 'Karte wieder ausblenden' }).click();
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('karte-einwilligung'))).toBeNull();
  const before = tileRequests.length;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Karte laden' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(tileRequests.length).toBe(before);
});

test('Wechsel Liste/Karte behält Filter, Adresse und "Zurück" (AC-2)', async ({ page }) => {
  await page.goto('/?tag=consulting');
  await page.getByPlaceholder('Suche nach Titel, Ort, Beschreibung…').fill('Berlin');
  await page.locator('.map-toggle').click();
  await expect(page).toHaveURL(/tag=consulting&ansicht=karte$/);
  await expect(page.getByPlaceholder('Suche nach Titel, Ort, Beschreibung…')).toHaveValue('Berlin');
  await expect(city(page, 'Berlin')).toContainText('1');
  await expect(page.locator('.map-toggle')).toContainText('Liste');
  await page.goBack();
  await expect(page).toHaveURL(/\?tag=consulting$/);
  await expect(page.locator('.day-group').first()).toBeVisible();
});

test('Kartenbilder nicht erreichbar: Hinweis, Städte bleiben nutzbar (AC-10)', async ({ page }) => {
  await page.unroute('https://tile.openstreetmap.org/**');
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
  await page.goto('/?ansicht=karte');
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.getByText('Die Kartenbilder lassen sich gerade nicht laden.')).toBeVisible();
  await city(page, 'München').click();
  await expect(page.locator('.map-selection .event-card')).toHaveCount(1);
});

test('Kein Überlauf; Knopf unten links verdeckt die Fußzeile nicht (AC-1, AC-11)', async ({ page }) => {
  await page.goto('/?ansicht=karte');
  await page.getByRole('button', { name: '1 ohne zuordenbaren Ort' }).click();
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.map-view');
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.locator('.map-marker').first()).toBeVisible();
  await expectNoPageOverflow(page);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const toggle = await page.locator('.map-toggle').boundingBox();
  expect(toggle.x).toBeLessThan(40);
  for (const link of await page.locator('.app-footer a').all()) {
    const box = await link.boundingBox();
    expect(box.y + box.height, 'Fußzeilen-Link liegt über dem Knopf').toBeLessThanOrEqual(toggle.y);
  }
});
