// Geschützte Ressourcen (Vision Stufe I). Schnittstellen nachgebildet; echte Logik: server/test/resources.test.js.
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test('Materialien: zu wenig Punkte gesperrt, dann freischalten und herunterladen', async ({ page }) => {
  const problems = watchPage(page);
  const st = { balance: 40, unlocked: false, calls: 0 };
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
  await page.route('**/api/auth/me', (r) => json(r, { email: 'a@example.com', origin: 'T', createdAt: 1, lastLoginAt: 2 }));
  // Profil und Merkliste im Konto (lib/profile/sync.js): leeres Konto, Speichern wird bestätigt
  await page.route('**/api/me/data/*', (r) => (r.request().method() === 'PUT' ? json(r, { ok: true, updatedAt: 1 }) : json(r, { data: null, updatedAt: null })));
  await page.route('**/api/me/visibility', (r) => json(r, { askedAt: 1, showProfile: false, showAttendance: false, showLeaderboard: false, hasProfile: false, profile: null }));
  await page.route('**/api/me/resources', (r) => json(r, { balance: st.balance, items: [{ id: 'check', category: 'CV & Anschreiben', title: 'Checkliste', description: 'Kurz und knapp', cost: 25, type: 'datei', unlocked: st.unlocked }, { id: 'teuer', title: 'Teuer', description: 'x', cost: 500, type: 'datei', unlocked: false }] }));
  await page.route('**/api/me/resources/check/unlock', (r) => {
    st.calls += 1;
    st.balance -= 25;
    st.unlocked = true;
    return json(r, { ok: true, balance: st.balance });
  });
  await page.goto('/materialien');
  await expect(page.getByText('40 Punkte')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Für 500 Punkte freischalten' })).toBeDisabled();
  await expect(page.getByText('Dir fehlen noch 460 Punkte.')).toBeVisible();
  await page.getByRole('button', { name: 'Für 25 Punkte freischalten' }).click();
  await expect(page.getByRole('link', { name: 'Herunterladen' })).toHaveAttribute('href', '/api/me/resources/check/content');
  await expect(page.getByText('15 Punkte')).toBeVisible();
  expect(st.calls).toBe(1);
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Materialien ohne Login: gesperrte Karten mit Preis, Inhalt nur nach Anmeldung', async ({ page }) => {
  const problems = watchPage(page);
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
  await page.route('**/api/auth/me', (r) => json(r, { error: 'Nicht angemeldet.' }, 401));
  await page.route('**/api/resources', (r) => json(r, { items: [{ id: 'skill', title: 'Skill Beispiel', description: 'Nur Vorschau', cost: 40, type: 'datei', category: 'Sonstiges' }] }));
  await page.goto('/materialien');
  await expect(page.getByRole('heading', { name: 'Skill Beispiel' })).toBeVisible();
  await expect(page.getByText('40 Punkte').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Anmelden, um freizuschalten' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Herunterladen' })).toHaveCount(0);
  await expectNoPageOverflow(page);
  // Die 401 auf /api/auth/me ist hier gewollt: so erkennt die App den Zustand "nicht angemeldet"
  expectClean(problems.filter((x) => !x.includes('/api/auth/me') && !x.includes('Failed to load resource')));
});
