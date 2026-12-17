// „So funktioniert's“: animierte Abläufe im Netzwerk (nur Darstellung, keine Daten)
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test.describe('Anleitung', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
    await page.route('**/api/auth/me', (r) => json(r, { email: 'a@example.com', origin: 'Test', createdAt: 1, lastLoginAt: 2, network: { incoming: 0 } }));
    await page.route('**/api/me/visibility', (r) => json(r, { askedAt: 1, showProfile: true, showAttendance: false, showLeaderboard: true, hasProfile: true, profile: null }));
    await page.route('**/api/me/data/*', (r) => (r.request().method() === 'PUT' ? json(r, { ok: true, updatedAt: 1 }) : json(r, { data: null, updatedAt: null })));
  });

  test('fünf Abläufe, Schritte per Klick und Weiter, ohne Fehler und Überlauf', async ({ page }) => {
    const guard = watchPage(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/netzwerk/anleitung');
    await expect(page.getByRole('heading', { level: 1, name: 'So funktioniert das Netzwerk' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(5);
    const qr = page.getByRole('region', { name: 'Jemanden zu deinen Kontakten hinzufügen' });
    await expect(qr.getByText('Unter Netzwerk → Kontakte findest du oben den Knopf')).toBeVisible();
    await qr.getByRole('button', { name: 'Weiter' }).click();
    await expect(qr.getByText('Der Event-Code gilt 24 Stunden')).toBeVisible();
    await qr.getByRole('button', { name: /Verbunden/ }).click();
    await expect(qr.getByText('Eine private Notiz sieht nur ihr selbst.')).toBeVisible();
    await qr.getByRole('button', { name: 'Weiter' }).click();
    await expect(qr.getByText('Unter Netzwerk → Kontakte findest du oben den Knopf')).toBeVisible();
    await expectNoPageOverflow(page);
    expectClean(guard);
  });

  test('läuft von selbst weiter und lässt sich pausieren', async ({ page }) => {
    await page.goto('/netzwerk/anleitung');
    const qr = page.getByRole('region', { name: 'Jemanden zu deinen Kontakten hinzufügen' });
    await expect(qr.getByText('Der Event-Code gilt 24 Stunden')).toBeVisible({ timeout: 8000 });
    await qr.getByRole('button', { name: 'Pause' }).click();
    await expect(qr.getByRole('button', { name: 'Abspielen' })).toBeVisible();
  });

  test('Link auf der Kontakte-Seite', async ({ page }) => {
    const guard = watchPage(page);
    await page.route('**/api/me/connections', (r) => json(r, { connected: [], incoming: [], outgoing: [] }));
    await page.route('**/api/me/suggestions', (r) => json(r, { items: [] }));
    await page.route('**/api/me/introductions', (r) => json(r, { items: [] }));
    await page.route('**/api/me/introduction-requests', (r) => json(r, { items: [] }));
    await page.goto('/netzwerk');
    await page.getByRole('link', { name: 'So funktioniert das Netzwerk' }).click();
    await expect(page).toHaveURL(/\/netzwerk\/anleitung$/);
    expectClean(guard);
  });

  test('mobil ohne seitlichen Überlauf', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/netzwerk/anleitung');
    await expectNoPageOverflow(page);
  });
});
