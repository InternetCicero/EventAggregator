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

const bar = (page) => page.locator('.tag-bar');
const tagButton = (page, name) => bar(page).getByRole('button', { name: new RegExp(`^${name} \\d+$`) });
const titles = (page) => page.locator('.event-card-title');

test('Mehrere Tags wählen und abwählen, ODER-Verknüpfung (AC-1, AC-2, AC-9)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/');
  await expect(titles(page)).toHaveCount(5);

  await tagButton(page, 'consulting').click();
  await expect(titles(page)).toHaveCount(2);
  await tagButton(page, 'universität').click();
  await expect(titles(page)).toHaveText(['Alpha Abend', 'Beta Treffen', 'Delta Uni']);
  await expect(tagButton(page, 'consulting')).toHaveAttribute('aria-pressed', 'true');

  // Abwählen über den Chip und über die Karte
  await page.locator('.filter-chip', { hasText: '#consulting' }).click();
  await expect(titles(page)).toHaveText(['Alpha Abend', 'Delta Uni']);
  await page.locator('.event-card').first().getByRole('button', { name: 'universität' }).click();
  await expect(titles(page)).toHaveCount(5);
  expectClean(problems);
});

test('Zahlen und zusammengeführte Schreibweisen, Herkunfts-Tags nur unter "Alle Tags" (AC-3 bis AC-5, AC-8)', async ({ page }) => {
  await page.goto('/');
  await expect(tagButton(page, 'universität')).toHaveText(/2$/);
  await expect(tagButton(page, 'uni')).toHaveCount(0);
  await expect(tagButton(page, 'hackathonhub')).toHaveCount(0);
  await expect(bar(page).locator('.tag-toggle')).toHaveCount(10);

  await bar(page).getByRole('button', { name: /^Alle Tags/ }).click();
  await expect(tagButton(page, 'hackathonhub')).toBeVisible();
  await page.getByLabel('Tag suchen').fill('hackathonhub');
  await expect(bar(page).locator('.tag-toggle')).toHaveCount(1);
  await tagButton(page, 'hackathonhub').click();
  await expect(titles(page)).toHaveText(['Gamma Hack']);
  // auch nach dem Zuklappen bleibt der gewählte Herkunfts-Tag in der Leiste
  await bar(page).getByRole('button', { name: 'Weniger Tags' }).click();
  await expect(tagButton(page, 'hackathonhub')).toHaveAttribute('aria-pressed', 'true');
});

test('Auswahl steht in der Adresse: Neuladen und "Zurück" (AC-6)', async ({ page }) => {
  await page.goto('/');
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

test('Unbekannter Tag im Link: Chip zum Entfernen, keine Fehler (AC-7)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/?tag=gibtesnicht');
  await expect(page.getByText('Keine Events gefunden.')).toBeVisible();
  await page.locator('.filter-chip', { hasText: '#gibtesnicht' }).click();
  await expect(titles(page)).toHaveCount(5);
  expectClean(problems);
});

test('Lange Tags laufen nirgends über (AC-10)', async ({ page }) => {
  await page.goto(`/?tag=${LONG_TAG}`);
  await expect(titles(page)).toHaveCount(1);
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.filter-bar');
  await expectNoElementOverflow(page, '.event-card');
  await bar(page).getByRole('button', { name: /^Alle Tags/ }).click();
  await expectNoPageOverflow(page);
});
