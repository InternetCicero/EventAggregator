// Job-Passung (Vision Stufe H): Sortierung nach Profil, Begründungen, kein Versand von Profildaten.
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const job = (id, title, extra = {}) => ({ id, title, company_name: `Firma ${id}`, description: '', job_type: 'praktikum', degree_level: 'egal', location: 'Berlin', work_mode: 'onsite', languages: 'de', deadline: null, ...extra });
const JOBS = [job(1, 'Büro Aushilfe', { job_type: 'trainee', location: 'Hamburg' }), job(2, 'Python Praktikum Data', { degree_level: 'master' })];

test('Jobs werden nach Profil sortiert, mit Begründung; "nur passende" filtert; nichts geht an /api/me', async ({ page }) => {
  const problems = watchPage(page);
  const me = [];
  page.on('request', (r) => r.url().includes('/api/me/') && me.push(r.url()));
  await page.route('**/api/jobs/meta', (r) => json(r, { jobTypes: [{ value: 'praktikum', label: 'Praktikum' }, { value: 'trainee', label: 'Traineeship' }], languages: [], sectors: [] }));
  await page.route('**/api/jobs?*', (r) => json(r, JOBS));
  await page.route('**/api/jobs', (r) => json(r, JOBS));
  await page.addInitScript(() => {
    localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, keywords: [], cities: { primary: 'Berlin', secondary: '' }, skills: [{ name: 'Python', level: 2 }], goals: [{ kind: 'Praktikum finden', field: 'Data' }] }));
  });
  await page.goto('/jobs');
  const titles = page.locator('.job-card .event-card-title');
  await expect(titles.first()).toHaveText('Python Praktikum Data');
  await expect(page.locator('.job-card').first().getByText(/Warum:/)).toBeVisible();
  await page.getByLabel('Nur passende Stellen zeigen').check();
  await expect(titles).toHaveCount(1);
  await expectNoPageOverflow(page);
  expect(me).toEqual([]);
  expectClean(problems);
});
