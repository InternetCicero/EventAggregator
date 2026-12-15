// Beendete Events der letzten 14 Tage am Ende der Event-Liste (zum nachträglichen Eintragen der Teilnahme)
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

test('Vergangene Events: eingeklappt, beim Öffnen nur die letzten 14 Tage', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/');
  await expect(page.getByText('Normales Event')).toBeVisible();
  await expect(page.getByText('Gerade vorbei')).toHaveCount(0);
  const section = page.locator('.recent-events');
  await section.scrollIntoViewIfNeeded();
  await section.getByRole('button', { name: /Vergangene Events anzeigen/ }).click();
  await expect(section.getByText('Gerade vorbei')).toBeVisible();
  await expect(section.getByText('Schon lange vorbei')).toHaveCount(0);
  await expectNoPageOverflow(page);
  await section.getByRole('button', { name: /ausblenden/ }).click();
  await expect(section.getByText('Gerade vorbei')).toHaveCount(0);
  expectClean(problems);
});
