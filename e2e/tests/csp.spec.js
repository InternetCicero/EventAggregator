// Content-Security-Policy (Spec 2026-12-07-security-haertung, F3, AC-8):
// Gegen den gebauten Stand (Port 5274) laufen alle Hauptseiten ohne Verstoß gegen die Richtlinie.
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean } = require('./helpers');

test.use({ baseURL: 'http://localhost:5274' });

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWmMIQAAAABJRU5ErkJggg==',
  'base64',
);

let violations;
test.beforeEach(async ({ page }) => {
  violations = [];
  await page.exposeFunction('reportCspViolation', (text) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      window.reportCspViolation(`${e.violatedDirective}: ${e.blockedURI}`);
    });
  });
  // Kartenbilder werden nachgebildet (keine Anfrage an OpenStreetMap im Test)
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ contentType: 'image/png', body: PNG }));
});

test('Die Seite trägt die Richtlinie und sie ist streng für Skripte', async ({ page }) => {
  await page.goto('/');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
});

for (const path of ['/', '/profil', '/fuer-dich', '/fuer-dich/check', '/merkliste', '/jobs', '/jobs/einreichen', '/einreichen', '/materialien', '/datenschutz', '/impressum']) {
  test(`Keine Verstöße gegen die Richtlinie auf ${path}`, async ({ page }) => {
    const problems = watchPage(page);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(violations, violations.join('\n')).toEqual([]);
    expectClean(problems);
  });
}

test('Karte nach Einwilligung lädt Kacheln ohne Verstoß', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/?ansicht=karte');
  await page.getByRole('button', { name: 'Karte laden' }).click();
  await expect(page.locator('.map-pin').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(violations, violations.join('\n')).toEqual([]);
  expectClean(problems);
});

test('Admin-Bereich: Anmeldung und alle Reiter ohne Verstoß', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/admin');
  await page.getByLabel('Nutzername').fill('admin');
  await page.getByLabel('Passwort').fill('e2e-test');
  await page.getByRole('button', { name: /einloggen|login|anmelden/i }).click();
  await expect(page.getByRole('heading', { name: 'Admin-Bereich' })).toBeVisible();
  for (const tab of ['Events', 'Stellen', 'Firmen', 'Statistik']) {
    await page.locator('.admin-tabs').getByRole('button', { name: tab }).click();
    await page.waitForLoadState('networkidle');
  }
  expect(violations, violations.join('\n')).toEqual([]);
  expectClean(problems);
});

test('Eine eingeschleuste Inline-Skriptausführung wird blockiert (die Richtlinie wirkt)', async ({ page }) => {
  await page.goto('/');
  const ran = await page.evaluate(() => {
    const s = document.createElement('script');
    s.textContent = 'window.__injected = true';
    document.head.appendChild(s);
    return !!window.__injected;
  });
  expect(ran).toBe(false);
  await expect.poll(() => violations.length).toBeGreaterThan(0);
});

// CV-Import (Spec 2026-12-11-profil-v2, 6.1): PDF-Leser und Worker laufen unter der strengen Richtlinie
test('PDF einlesen verstößt nicht gegen die Richtlinie (Worker kommt von der eigenen Domain)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/profil');
  await page.getByRole('button', { name: 'CV einlesen' }).click();
  await page.getByLabel(/PDF auswählen/).setInputFiles(require('node:path').join(__dirname, '..', 'fixtures', 'cv-beispiel.pdf'));
  await expect(page.locator('.cv-suggest').getByText('Python (sehr gut)')).toBeVisible({ timeout: 20000 });
  expect(violations, violations.join('\n')).toEqual([]);
  expectClean(problems);
});
