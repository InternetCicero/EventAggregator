// Stellen nur mit Konto (Spec 2026-12-15-jobs-nur-mit-konto). Schnittstellen nachgebildet; echte Logik: server/test/jobs-members-only.test.js.
const { test, expect } = require('@playwright/test');
const { expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const META = { jobTypes: [{ value: 'praktikum', label: 'Praktikum' }], languages: [], sectors: [] };

test('Ohne Konto: /jobs zeigt gesperrte Karten ohne Titel und Firma, Detail verweist auf Anmeldung', async ({ page }) => {
  let jobCalls = 0;
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
  await page.route('**/api/auth/me', (r) => json(r, { error: 'Nicht angemeldet.' }, 401));
  await page.route('**/api/jobs/meta', (r) => json(r, META));
  await page.route('**/api/jobs/teaser', (r) => json(r, { total: 7, items: [{ job_type: 'praktikum', degree_level: 'master', work_mode: 'hybrid', location: 'Berlin' }] }));
  await page.route(/\/api\/jobs(\/\d+)?(\?.*)?$/, (r) => {
    jobCalls += 1;
    return json(r, { error: 'Nicht angemeldet' }, 401);
  });
  await page.goto('/jobs');
  await expect(page.getByText('7 Stellen warten auf dich.')).toBeVisible();
  await expect(page.getByRole('article', { name: 'Gesperrte Stelle' })).toContainText('Berlin');
  await expect(page.getByRole('link', { name: 'Anmelden, um freizuschalten' })).toBeVisible();
  await expectNoPageOverflow(page);

  await page.goto('/jobs/1');
  await expect(page.getByText('Stellen sind nur mit Konto sichtbar.')).toBeVisible();

  await page.goto('/fuer-dich');
  await expect(page.getByRole('article', { name: 'Gesperrte Stelle' }).first()).toBeVisible();
  await expectNoPageOverflow(page);
  expect(jobCalls).toBe(0);
});
