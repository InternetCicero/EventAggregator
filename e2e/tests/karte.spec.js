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
  // drei nahe Städte: bilden bei Übersichtszoom einen Cluster
  ev(6, 'Duesseldorf Abend', 'Düsseldorf'),
  ev(7, 'Koeln Abend', 'Köln'),
  ev(8, 'Essen Abend', 'Essen'),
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
  // wie der Server: Suchtext filtert nach Titel, Ort und Beschreibung
  await page.route(/\/api\/events(\?.*)?$/, (route) => {
    const q = (new URL(route.request().url()).searchParams.get('search') || '').toLowerCase();
    const list = q ? EVENTS.filter((e) => `${e.title} ${e.location}`.toLowerCase().includes(q)) : EVENTS;
    return route.fulfill({ json: list });
  });
  // Kartenbilder werden nachgebildet: im CI geht keine Anfrage an OpenStreetMap
  await page.route('https://tile.openstreetmap.org/**', (route) => {
    tileRequests.push(route.request());
    return route.fulfill({ contentType: 'image/png', body: PNG });
  });
});

const zoomOf = (r) => Number(new URL(r.url()).pathname.split('/')[1]);
const maxZoom = () => (tileRequests.length ? Math.max(...tileRequests.map(zoomOf)) : 0);
// wartet, bis die Karte nicht mehr weiterzoomt (Zoomanimation, Kachelanfragen)
async function settledZoom(page) {
  let last = -1;
  for (;;) {
    const z = maxZoom();
    if (z === last) return z;
    last = z;
    await page.waitForTimeout(450);
  }
}
const isMobile = (page) => page.viewportSize().width < 900;
const city = (page, name) => page.locator('.city-list').getByRole('button', { name: new RegExp(`^${name}`) });

// Am Handy ist die Schublade zunächst eingeklappt: einmal tippen öffnet sie auf halbe Höhe
async function openDrawer(page) {
  if (isMobile(page) && (await page.locator('.map-drawer.snap-peek').count())) await page.locator('.drawer-handle').click();
}

async function loadMap(page, url = '/?ansicht=karte') {
  await page.goto(url);
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.locator('.map-pin').first()).toBeVisible();
}

test('Ohne Einwilligung: keine fremden Anfragen, Städteliste und Events nutzbar (AC-3, AC-7)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/');
  await page.locator('.map-toggle').click();
  await expect(page.getByRole('button', { name: 'Karte laden' })).toBeVisible();
  await openDrawer(page);
  await expect(city(page, 'Berlin')).toContainText('2');
  await city(page, 'Berlin').click();
  await expect(page.locator('.drawer-events .event-card')).toHaveCount(2);
  await page.getByRole('button', { name: '← Alle Städte' }).click();
  await page.getByRole('button', { name: '1 online' }).click();
  await expect(page.locator('.drawer-events .event-card-title')).toHaveText(['Zoom']);
  await page.getByRole('button', { name: '← Alle Städte' }).click();
  await page.getByRole('button', { name: '1 ohne zuordenbaren Ort' }).click();
  await expect(page.locator('.drawer-events .event-card-title')).toHaveText(['Irgendwo']);
  await page.waitForLoadState('networkidle');
  expect(external, external.join('\n')).toEqual([]);
  expectClean(problems);
});

test('Vollflächige Karte, Seite scrollt nicht, Zurück zur Liste stellt Scrollen wieder her (AC-1)', async ({ page }) => {
  await loadMap(page);
  const vh = page.viewportSize().height;
  const box = await page.locator('.map-canvas').boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(vh * 0.7);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
  await expectNoPageOverflow(page);
  await page.locator('.map-toggle').click();
  await expect(page.locator('body')).not.toHaveClass(/map-open/);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');
  await expect(page.locator('.day-group').first()).toBeVisible();
});

test('Einwilligung ohne Merken: Quellenangabe, Referrer nur Domain, nach Neuladen weg (AC-5)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/?ansicht=karte&tag=consulting');
  expect(tileRequests.length).toBe(0);
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.locator('.map-pin')).toHaveCount(2);
  await expect(page.locator('.map-attribution')).toContainText('OpenStreetMap');
  await expect(page.locator('.map-attribution a[href*="openstreetmap.org/copyright"]')).toBeVisible();
  await expect.poll(() => tileRequests.length).toBeGreaterThan(0);
  expect((await tileRequests[0].allHeaders()).referer).toBe(new URL('/', page.url()).href);
  const pin = await page.locator('.map-pin').first().boundingBox();
  expect(Math.min(pin.width, pin.height)).toBeGreaterThanOrEqual(32);
  expectClean(problems);

  await page.reload();
  await expect(page.getByRole('button', { name: 'Karte laden' })).toBeVisible();
});

test('Wahl merken und widerrufen (AC-4)', async ({ page }) => {
  await page.goto('/?ansicht=karte');
  await page.getByLabel('Wahl merken').check();
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.locator('.map-pin').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.map-pin').first()).toBeVisible();

  await openDrawer(page);
  await page.getByRole('button', { name: 'Karte wieder ausblenden' }).click();
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('karte-einwilligung'))).toBeNull();
  const before = tileRequests.length;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Karte laden' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(tileRequests.length).toBe(before);
});

test('Klick auf einen Punkt oder in die Liste fliegt zur Stadt, markiert sie und zeigt ihre Events (AC-3)', async ({ page }) => {
  await loadMap(page);
  expect(maxZoom()).toBeLessThan(9); // Übersicht auf DACH
  await page.getByTitle('München: 1 Event').click();
  await expect.poll(maxZoom).toBeGreaterThanOrEqual(11);
  await expect(page.locator('.drawer-events .event-card-title')).toHaveText(['Muenchen']);
  await expect(page.locator('.map-pin.is-active')).toHaveCount(1);

  // Auswahl über die Liste: zurück zur Übersicht, dann Berlin
  await page.getByRole('button', { name: '← Alle Städte' }).click();
  await openDrawer(page);
  await city(page, 'Berlin').click();
  await expect(page.locator('.drawer-events .event-card')).toHaveCount(2);
  await expect(page.locator('.drawer-head h2')).toContainText('Berlin');
});

test('Zoom per Knopf, Mausrad und Tastatur (AC-2)', async ({ page }) => {
  await loadMap(page);
  const start = maxZoom();
  await page.getByRole('button', { name: 'Vergrößern' }).click();
  await page.getByRole('button', { name: 'Vergrößern' }).click();
  await expect.poll(maxZoom).toBeGreaterThan(start); // Kacheln kommen in ganzen Zoomstufen

  const afterButtons = await settledZoom(page);
  const box = await page.locator('.map-canvas').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -1200);
  await expect.poll(maxZoom).toBeGreaterThan(afterButtons);

  const afterWheel = await settledZoom(page);
  await page.locator('.map-canvas').focus();
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  await expect.poll(maxZoom).toBeGreaterThan(afterWheel);

  // Bedienelemente: eine Gruppe, mindestens 44 px
  for (const b of await page.locator('.map-controls button').all()) {
    const r = await b.boundingBox();
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
  }
});

const zoomAttr = (page) => page.locator('.map-canvas').getAttribute('data-zoom').then(Number);

test('DACH, Europa und "Auf alle Ergebnisse zoomen" (AC-2, AC-5)', async ({ page }) => {
  await loadMap(page);
  const dach = await zoomAttr(page);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Vergrößern' }).click();
  await expect.poll(() => zoomAttr(page)).toBeGreaterThan(dach + 1);

  await page.getByRole('button', { name: 'Europa' }).click();
  await expect.poll(() => zoomAttr(page)).toBeLessThan(dach);
  await page.getByRole('button', { name: 'DACH' }).click();
  await expect.poll(() => zoomAttr(page)).toBe(dach);

  // alle Ergebnisse: Ausschnitt reicht bis München/Berlin/Rhein-Ruhr, also deutlich weiter als Stadtebene
  await page.getByRole('button', { name: 'Vergrößern' }).click();
  await page.getByRole('button', { name: 'Auf alle Ergebnisse zoomen' }).click();
  await expect.poll(() => zoomAttr(page)).toBeLessThan(9);
});

test('Filter ändern passt den Ausschnitt an, bis man selbst bewegt hat (AC-5)', async ({ page }) => {
  await loadMap(page);
  const before = maxZoom();
  await page.getByPlaceholder('Suche nach Titel, Ort, Beschreibung…').fill('Muenchen');
  await expect.poll(maxZoom).toBeGreaterThanOrEqual(10); // nur noch München: Ausschnitt rückt heran
  expect(maxZoom()).toBeGreaterThan(before);
});

test('Nahe Städte bilden einen Cluster mit der Summe (AC-4)', async ({ page }) => {
  await loadMap(page);
  const cluster = page.locator('.map-pin.is-cluster');
  await expect(cluster).toHaveCount(1);
  await expect(cluster).toHaveText('3'); // Düsseldorf, Köln, Essen je ein Event
  await openDrawer(page);
  for (const name of ['Düsseldorf', 'Köln', 'Essen']) await expect(city(page, name)).toContainText('1');
  const before = maxZoom();
  await cluster.click();
  await expect.poll(maxZoom).toBeGreaterThan(before);
});

test('Schublade am Handy: drei Rastpunkte per Tippen und Tastatur (AC-6, AC-10)', async ({ page }) => {
  test.skip(!isMobile(page), 'nur Handy');
  await loadMap(page);
  const drawer = page.locator('.map-drawer');
  await expect(drawer).toHaveClass(/snap-peek/);
  const handle = page.locator('.drawer-handle');
  await handle.click();
  await expect(drawer).toHaveClass(/snap-half/);
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  await expect(drawer).toHaveClass(/snap-full/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(drawer).toHaveClass(/snap-peek/);
  // Karte dahinter bleibt bedienbar
  const start = maxZoom();
  await page.getByRole('button', { name: 'Vergrößern' }).click();
  await expect.poll(maxZoom).toBeGreaterThan(start);
  // Wischen nach oben öffnet die Schublade
  const b = await handle.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y - 260, { steps: 8 });
  await page.mouse.up();
  await expect(drawer).not.toHaveClass(/snap-peek/);
});

test('Desktop: Panel rechts statt Schublade, Liste sofort sichtbar (AC-6)', async ({ page }) => {
  test.skip(isMobile(page), 'nur Desktop');
  await loadMap(page);
  await expect(page.locator('.drawer-handle')).toHaveCount(0);
  await expect(city(page, 'Berlin')).toBeVisible();
});

test('Kartenbilder nicht erreichbar: Hinweis, Städte bleiben nutzbar (AC-7)', async ({ page }) => {
  await page.unroute('https://tile.openstreetmap.org/**');
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort());
  await page.goto('/?ansicht=karte');
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.getByText('Die Kartenbilder lassen sich gerade nicht laden.')).toBeVisible();
  await openDrawer(page);
  await city(page, 'München').click();
  await expect(page.locator('.drawer-events .event-card')).toHaveCount(1);
});

test('Kein Überlauf, Glas-Flächen, Kontrast auf Glas (AC-8, AC-9, AC-11)', async ({ page }) => {
  const problems = watchPage(page);
  await loadMap(page);
  await openDrawer(page);
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.map-drawer');
  await expectNoElementOverflow(page, '.map-search');
  // Glas mit Unschärfe, bei "Transparenz reduzieren" (auch im Headless-Chromium aktiv) deckend
  const glass = await page.locator('.map-search').evaluate((el) => ({
    blur: getComputedStyle(el).backdropFilter,
    bg: getComputedStyle(el).backgroundColor,
    reduced: matchMedia('(prefers-reduced-transparency: reduce)').matches,
  }));
  if (glass.reduced) {
    expect(glass.blur).toBe('none');
    expect(glass.bg).toBe('rgb(255, 255, 255)');
  } else {
    expect(glass.blur).not.toBe('none');
  }

  // Text auf Glas über hellen und dunklen Kartenstellen (Wasser, Park, Straße, sehr dunkel)
  const ratios = await page.evaluate(() => {
    const parse = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const backs = [[170, 211, 223], [200, 250, 204], [242, 239, 233], [120, 120, 120], [60, 60, 60]];
    const out = [];
    const check = (sel, glassSel) => {
      const el = document.querySelector(sel);
      const glass = document.querySelector(glassSel);
      if (!el || !glass) return;
      // immer die durchscheinende Variante prüfen (Token), auch wenn die Umgebung deckende Flächen erzwingt
      const [r, g, b, a = 1] = parse(getComputedStyle(document.documentElement).getPropertyValue('--glass-bg'));
      const text = parse(getComputedStyle(el).color).slice(0, 3);
      for (const back of backs) {
        const comp = [r, g, b].map((v, i) => v * a + back[i] * (1 - a));
        out.push([sel, Math.round(ratio(text, comp) * 10) / 10]);
      }
    };
    check('.drawer-head h2', '.map-drawer');
    check('.drawer-head small', '.map-drawer');
    check('.city-button', '.map-drawer');
    check('.map-search-count', '.map-search');
    check('.map-attribution', '.map-attribution');
    return out;
  });
  expect(ratios.length).toBeGreaterThan(0);
  for (const [sel, ratio] of ratios) expect(ratio, `${sel} Kontrast`).toBeGreaterThanOrEqual(4.5);
  expectClean(problems);
});

test('Wechsel Liste/Karte behält Filter, Adresse und "Zurück" (AC-2)', async ({ page }) => {
  await page.goto('/?tag=consulting');
  await page.getByPlaceholder('Suche nach Titel, Ort, Beschreibung…').fill('Berlin');
  await page.locator('.map-toggle').click();
  await expect(page).toHaveURL(/q=Berlin&tag=consulting&ansicht=karte$/);
  await expect(page.getByPlaceholder('Suche nach Titel, Ort, Beschreibung…')).toHaveValue('Berlin');
  await openDrawer(page);
  await expect(city(page, 'Berlin')).toContainText('1');
  await expect(page.locator('.map-toggle')).toContainText('Liste');
  await page.goBack();
  await expect(page).toHaveURL(/\?q=Berlin&tag=consulting$/);
  await expect(page.locator('.day-group').first()).toBeVisible();
});

test('Einwilligungskarte wird vom Seitenpanel nicht überdeckt, auch bei schmalem Desktop (AC-7)', async ({ page }) => {
  test.skip(isMobile(page), 'nur Desktop');
  await page.setViewportSize({ width: 1000, height: 720 });
  await page.goto('/?ansicht=karte');
  const card = await page.locator('.map-consent').boundingBox();
  const panel = await page.locator('.map-drawer').boundingBox();
  expect(card.x + card.width, 'Karte endet vor dem Panel').toBeLessThanOrEqual(panel.x);
});
