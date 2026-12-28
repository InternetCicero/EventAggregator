const { test, expect } = require('@playwright/test');
const {
  watchPage,
  expectClean,
  expectNoPageOverflow,
  expectNoElementOverflow,
} = require('./helpers');

const PUBLIC_PAGES = [
  ['Veranstaltungen', '/'],
  ['Event einreichen', '/einreichen'],
  ['Stellen', '/jobs'],
  ['Stelle einreichen', '/jobs/einreichen'],
  ['Materialien', '/materialien'],
  ['Datenschutz', '/datenschutz'],
  ['Impressum', '/impressum'],
];

for (const [name, path] of PUBLIC_PAGES) {
  test(`${name}: kein Seitenüberlauf, keine Konsolenfehler`, async ({ page }) => {
    const problems = watchPage(page);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expectNoPageOverflow(page);
    expectClean(problems);
  });
}

test('Eventkarten: extrem lange Texte laufen nicht über', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.event-card')).toHaveCount(2);
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.event-card');
});

test('Stellenkarten und Detailseite: extrem lange Texte laufen nicht über', async ({ page }) => {
  await page.goto('/jobs');
  await expect(page.locator('.job-card')).toHaveCount(2);
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.job-card');

  await page.locator('.job-card').filter({ hasText: 'Supercali' }).locator('a').first().click();
  await page.waitForLoadState('networkidle');
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, 'main');
});

test('Materialien: Detailseite läuft nicht über', async ({ page }) => {
  await page.goto('/materialien');
  await page.locator('a[href^="/materialien/"]').first().click();
  await page.waitForLoadState('networkidle');
  await expectNoPageOverflow(page);
});

test('Navigation ist erreichbar und überlappt keine Inhalte', async ({ page }) => {
  await page.goto('/');
  const nav = page.locator('.app-nav');
  await expect(nav).toBeVisible();
  for (const label of ['Für dich', 'Gemerkt', 'Ich']) {
    const link = nav.getByRole('link', { name: label, exact: true }).first();
    await expect(link, label).toBeVisible();
  }
  const navBox = await nav.boundingBox();
  const mainBox = await page.locator('main').first().boundingBox();
  const apart =
    mainBox.x >= navBox.x + navBox.width - 1 || // Seitenleiste links
    mainBox.y >= navBox.y + navBox.height - 1;
  const pinnedBottom = await page.locator('.app-side').evaluate((el) => getComputedStyle(el).position === 'fixed'); // untere Leiste am Handy: Inhalt hat Polster darunter
  const padding = await page.locator('main').first().evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
  expect(apart || (pinnedBottom && padding >= navBox.height), 'Inhalt und Navigation überlappen nicht').toBe(true);
});

test('Für dich: Events und Jobs, Chips filtern, ohne Überlauf', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/entdecken'); // leitet auf /fuer-dich um
  await expect(page).toHaveURL(/\/fuer-dich$/);
  await expect(page.getByRole('heading', { name: /^Events \(\d+\)$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Jobs & Praktika' })).toBeVisible();
  await page.getByRole('button', { name: 'Jobs', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Events \(\d+\)$/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Jobs', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expectNoPageOverflow(page);
  expectClean(problems);
});
