const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow, expectNoElementOverflow } = require('./helpers');

const LONG_TAG = 'sehrlangesschlagwort'.repeat(4);
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const ev = (id, title, tags) => ({
  id,
  title,
  category: 'Networking',
  format: 'onsite',
  start_date: `${day(id)}T18:00`,
  location: 'Frankfurt',
  source: 'manual',
  tags,
});

// Feste Eventliste, damit die Zahlen unabhängig von den übrigen Testdaten sind
const EVENTS = [
  ev(1, 'Alpha Abend', ['consulting', 'universität']),
  ev(2, 'Beta Treffen', ['consulting']),
  ev(3, 'Gamma Hack', ['hackathon', 'hackathonhub']),
  ev(4, 'Delta Uni', ['uni']),
  ev(5, 'Epsilon', [LONG_TAG, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k']),
];

test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/events(\?.*)?$/, (route) => route.fulfill({ json: EVENTS }));
});

const titles = (page) => page.locator('.event-card-title');
const sheet = (page) => page.getByRole('dialog', { name: 'Filter' });
const openSheet = (page) => page.locator('.es-filter-btn').first().click();
const tagButton = (page, name) => sheet(page).getByRole('button', { name: new RegExp(`^${name} \\d+$`) });

test('Mehrere Schlagwörter wählen und abwählen, ODER-Verknüpfung', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/');
  await expect(titles(page)).toHaveCount(5);

  await openSheet(page);
  await tagButton(page, 'consulting').click();
  await expect(titles(page)).toHaveCount(2);
  await expect(sheet(page).getByRole('button', { name: '2 Events anzeigen' })).toBeVisible();
  await tagButton(page, 'universität').click();
  await expect(titles(page)).toHaveText(['Alpha Abend', 'Beta Treffen', 'Delta Uni']);
  await expect(tagButton(page, 'consulting')).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).getByRole('button', { name: /Events anzeigen$/ }).click();
  await expect(sheet(page)).toHaveCount(0);

  // Abwählen über den Chip und über die Karte
  await page.locator('.filter-chip', { hasText: '#consulting' }).click();
  await expect(titles(page)).toHaveText(['Alpha Abend', 'Delta Uni']);
  await page.locator('.event-card').first().getByRole('button', { name: 'universität' }).click();
  await expect(titles(page)).toHaveCount(5);
  expectClean(problems);
});

test('Zahlen und zusammengeführte Schreibweisen, Herkunfts-Tags nur über die Suche', async ({ page }) => {
  await page.goto('/');
  await openSheet(page);
  await expect(tagButton(page, 'universität')).toHaveText(/2$/);
  await expect(tagButton(page, 'uni')).toHaveCount(0);
  await expect(tagButton(page, 'hackathonhub')).toHaveCount(0);

  await page.getByLabel('Schlagwort suchen').fill('hackathonhub');
  await tagButton(page, 'hackathonhub').click();
  await expect(titles(page)).toHaveText(['Gamma Hack']);
  // auch ohne Suchtext bleibt der gewählte Herkunfts-Tag sichtbar
  await page.getByLabel('Schlagwort suchen').fill('');
  await expect(tagButton(page, 'hackathonhub')).toHaveAttribute('aria-pressed', 'true');
});

test('Auswahl steht in der Adresse: Neuladen und "Zurück"', async ({ page }) => {
  await page.goto('/');
  await openSheet(page);
  await tagButton(page, 'consulting').click();
  await tagButton(page, 'universität').click();
  await expect(page).toHaveURL(/\?tag=consulting&tag=universit[^&]+$/);

  await page.reload();
  await expect(titles(page)).toHaveCount(3);

  await page.goBack();
  await expect(page).toHaveURL(/\?tag=consulting$/);
  await expect(titles(page)).toHaveCount(2);

  await page.goto('/?tag=consulting&tag=universität');
  await expect(titles(page)).toHaveCount(3);
});

test('Unbekannter Tag im Link: Chip zum Entfernen, keine Fehler', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/?tag=gibtesnicht');
  await expect(page.getByText('Keine Events gefunden.')).toBeVisible();
  await page.locator('.filter-chip', { hasText: '#gibtesnicht' }).click();
  await expect(titles(page)).toHaveCount(5);
  expectClean(problems);
});

test('Lange Tags laufen nirgends über', async ({ page }) => {
  await page.goto(`/?tag=${LONG_TAG}`);
  await expect(titles(page)).toHaveCount(1);
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.es-summary');
  await expectNoElementOverflow(page, '.event-card');
  await openSheet(page);
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.fs-panel');
});
