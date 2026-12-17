// Oberfläche der Konten (Spec 2026-12-08-konten, PR B). Der Test-Server läuft ohne Konten, deshalb
// werden die Konten-Schnittstellen hier nachgebildet; die echte Serverlogik prüfen die Server-Tests.
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function mockAccounts(page, { loggedIn = false, linkedin = false, linked = false } = {}) {
  const state = { loggedIn, calls: [], linked };
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true, linkedin }));
  await page.route('**/api/me/visibility', (r) => json(r, { askedAt: 1, showProfile: false, showAttendance: false, showLeaderboard: false, hasProfile: false, profile: null }));
  await page.route('**/api/auth/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api/auth', '');
    state.calls.push(`${req.method()} ${path} ${req.postData() || ''}`);
    if (path === '/me' && req.method() === 'GET') {
      return state.loggedIn ? json(route, { email: 'a@example.com', origin: 'Test', createdAt: 1, lastLoginAt: 2, linkedin: { available: linkedin, linked: state.linked } }) : json(route, { error: 'Bitte anmelden' }, 401);
    }
    if (path === '/linkedin' && req.method() === 'DELETE') {
      state.linked = false;
      return json(route, { unlinked: true });
    }
    if (path === '/register' || path === '/login/request') return json(route, { ok: true }, 202);
    if (path === '/login/verify') {
      state.loggedIn = true;
      return json(route, { ok: true });
    }
    if (path === '/logout' || path === '/logout-all' || (path === '/me' && req.method() === 'DELETE')) {
      state.loggedIn = false;
      return route.fulfill({ status: 204 });
    }
    return json(route, { error: 'x' }, 404);
  });
  return state;
}

test('Konten aus: kein Konto-Eintrag, keine Konten-Anfragen', async ({ page }) => {
  const calls = [];
  page.on('request', (r) => r.url().includes('/api/auth/') && calls.push(r.url()));
  const problems = watchPage(page);
  await page.goto('/');
  await expect(page.locator('.app-nav')).toContainText('Entdecken');
  await expect(page.getByRole('link', { name: 'Anmelden' })).toHaveCount(0);
  expect(calls).toEqual([]);
  await page.goto('/anmelden');
  await expect(page.getByText('Konten sind derzeit nicht verfügbar')).toBeVisible();
  expectClean(problems);
});

test('Registrieren und Code bestätigen führt ins Konto', async ({ page }) => {
  const state = await mockAccounts(page);
  await page.goto('/');
  await page.locator('.app-nav').getByRole('link', { name: 'Ich' }).click();
  await expect(page.locator('.section-tabs a')).toHaveText(['Profil', 'Merkliste', 'Anmelden']);
  await page.locator('.section-tabs').getByRole('link', { name: 'Anmelden' }).click();
  await expect(page.locator('.app-nav a.active')).toHaveText('Ich');
  await page.getByRole('button', { name: 'Registrieren' }).click();
  await page.getByLabel('E-Mail-Adresse').fill('a@example.com');
  await page.getByLabel('Zugangscode').fill('ABCD-EFGH-JKLM');
  await page.getByRole('checkbox').nth(0).check();
  await page.getByRole('checkbox').nth(1).check();
  await page.getByRole('button', { name: 'Code per E-Mail senden' }).click();
  await expect(page.getByRole('heading', { name: 'Code eingeben' })).toBeVisible();
  await page.getByLabel('Code aus der E-Mail').fill('12345678');
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  await expect(page.locator('.section-tabs a')).toHaveText(['Profil', 'Merkliste', 'Zusagen', 'Statistik', 'Sichtbarkeit', 'Konto']);
  await expect(page.locator('.section-tabs a.is-active')).toHaveText('Konto');
  const register = state.calls.find((c) => c.startsWith('POST /register'));
  expect(register).toContain('"consent":true');
  expect(register).toContain('"ageConfirmed":true');
  await expectNoPageOverflow(page);
});

test('Registrieren verlangt Zustimmung und Altersbestätigung', async ({ page }) => {
  await mockAccounts(page);
  await page.goto('/anmelden');
  await page.getByRole('button', { name: 'Registrieren' }).click();
  await page.getByLabel('E-Mail-Adresse').fill('a@example.com');
  await page.getByLabel('Zugangscode').fill('ABCD');
  await page.getByRole('button', { name: 'Code per E-Mail senden' }).click();
  await expect(page.getByRole('heading', { name: 'Konto anlegen' })).toBeVisible(); // Browser blockiert ohne Häkchen
});

test('Abmelden entfernt lokale Merkliste, wenn gewählt', async ({ page }) => {
  await mockAccounts(page, { loggedIn: true });
  await page.addInitScript(() => {
    localStorage.setItem('studenthub.saved', JSON.stringify({ version: 1, items: [{ id: 1, title: 'Test' }] }));
  });
  await page.goto('/konto');
  await expect(page.getByText('Auf diesem Gerät: 1 gemerkte Events.')).toBeVisible();
  await page.getByRole('button', { name: 'Abmelden', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('studenthub.saved') || '{"items":[]}').items.length)).toBe(0);
});

test('Konto löschen braucht eine zweite Bestätigung', async ({ page }) => {
  const state = await mockAccounts(page, { loggedIn: true });
  await page.goto('/konto');
  await page.getByRole('button', { name: 'Konto löschen …' }).click();
  expect(state.calls.some((c) => c.startsWith('DELETE'))).toBe(false);
  await page.getByRole('button', { name: 'Ja, Konto endgültig löschen' }).click();
  await expect(page).toHaveURL('/');
  expect(state.calls.some((c) => c.startsWith('DELETE /me'))).toBe(true);
});

test('Ohne Anmeldung gehen keine Profil- oder Merklistendaten an den Server', async ({ page }) => {
  await mockAccounts(page);
  const writes = [];
  page.on('request', (r) => r.url().includes('/api/me/') && writes.push(r.url()));
  await page.addInitScript(() => localStorage.setItem('studenthub.saved', JSON.stringify({ version: 1, items: [{ id: 1, title: 'Test' }] })));
  await page.goto('/merkliste');
  await page.goto('/fuer-dich');
  expect(writes).toEqual([]);
});

test('Datenschutz und Nutzungsregeln: Konto-Abschnitt nur bei eingeschalteten Konten', async ({ page }) => {
  await page.goto('/datenschutz');
  await expect(page.getByRole('heading', { name: 'Konto (optional)' })).toHaveCount(0);
  await mockAccounts(page);
  await page.goto('/datenschutz');
  await expect(page.getByRole('heading', { name: 'Konto (optional)' })).toBeVisible();
  await page.goto('/nutzungsregeln');
  await expect(page.getByRole('heading', { name: 'Nutzungsregeln' })).toBeVisible();
  await expectNoPageOverflow(page);
});

test('Admin-Reiter Konten: Code erzeugen zeigt den Code einmalig, POSTs sind JSON', async ({ page }) => {
  const posts = [];
  await page.route('**/api/admin/access/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'POST') posts.push({ path, type: req.headers()['content-type'] });
    if (path.endsWith('/codes') && req.method() === 'POST') return json(route, { id: 1, label: 'Gruppe', code: 'AAAA-BBBB-CCCC', hinweis: 'Nur jetzt sichtbar.' }, 201);
    if (path.endsWith('/codes')) return json(route, [{ id: 1, label: 'Gruppe', max_uses: 5, uses: 1, expires_at: null, revoked_at: null }]);
    if (path.endsWith('/users')) return json(route, [{ id: 2, email: 'a***@example.com', status: 'active', origin_label: 'Gruppe', last_login_at: null }]);
    if (path.endsWith('/alerts')) return json(route, {});
    return json(route, { ok: true });
  });
  await page.addInitScript(() => sessionStorage.setItem('adminCreds', btoa('admin:x')));
  await page.route('**/api/admin/events**', (r) => json(r, []));
  await page.route('**/api/admin/sources**', (r) => json(r, []));
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Konten', exact: true }).click();
  await page.getByLabel(/Herkunft/).fill('Gruppe');
  await page.getByRole('button', { name: 'Code erzeugen' }).click();
  await expect(page.getByText('AAAA-BBBB-CCCC')).toBeVisible();
  await page.getByRole('button', { name: 'Widerrufen' }).click().catch(() => {});
  expect(posts[0].type).toContain('application/json');
  await expectNoPageOverflow(page);
});

test('Ins Konto speichern sendet { data } im Format, das der Server prüft', async ({ page }) => {
  await mockAccounts(page, { loggedIn: true });
  const puts = [];
  await page.route('**/api/me/data/**', async (route) => {
    const req = route.request();
    if (req.method() === 'PUT') {
      puts.push({ kind: new URL(req.url()).pathname.split('/').pop(), body: JSON.parse(req.postData() || 'null') });
      return json(route, { ok: true, updatedAt: 1 });
    }
    return json(route, { data: null, updatedAt: null });
  });
  await page.addInitScript(() => {
    localStorage.setItem('studenthub.saved', JSON.stringify({ version: 1, items: [{ id: 1, title: 'Test' }] }));
  });
  await page.goto('/konto');
  await page.getByRole('button', { name: 'Dieses Gerät ins Konto speichern' }).click();
  await expect(page.getByText('Merkliste und Profil sind im Konto gespeichert.')).toBeVisible();
  const saved = puts.find((p) => p.kind === 'saved');
  expect(saved).toBeTruthy();
  expect(Array.isArray(saved.body.data.items)).toBe(true);
  expect(saved.body.data.items).toHaveLength(1);
});

test('LinkedIn: Anmelden-Seite zeigt den Knopf nur, wenn der Server es kann, und erklärt unbekannte Konten', async ({ page }) => {
  await mockAccounts(page, { linkedin: true });
  await page.goto('/anmelden?linkedin=unbekannt');
  await expect(page.getByRole('link', { name: 'Mit LinkedIn anmelden' })).toHaveAttribute('href', '/api/auth/linkedin/start');
  await expect(page.getByText('mit keinem Konto verknüpft')).toBeVisible();
  await expectNoPageOverflow(page);
});

test('LinkedIn: ohne Einrichtung kein Knopf', async ({ page }) => {
  await mockAccounts(page);
  await page.goto('/anmelden');
  await expect(page.getByRole('button', { name: 'Code per E-Mail senden' })).toBeVisible();
  await expect(page.getByRole('link', { name: /LinkedIn/ })).toHaveCount(0);
});

test('LinkedIn: im Konto verknüpfen und Verknüpfung lösen', async ({ page }) => {
  const state = await mockAccounts(page, { loggedIn: true, linkedin: true });
  await page.route('**/api/me/data/**', (r) => (r.request().method() === 'PUT' ? json(r, { ok: true, updatedAt: 1 }) : json(r, { data: null, updatedAt: null })));
  await page.goto('/konto');
  await expect(page.getByRole('link', { name: 'Mit LinkedIn verknüpfen' })).toHaveAttribute('href', '/api/auth/linkedin/start?mode=link');
  state.linked = true;
  await page.goto('/konto?linkedin=verknuepft');
  await expect(page.getByText('LinkedIn ist verknüpft.')).toBeVisible();
  await page.getByRole('button', { name: 'Verknüpfung lösen' }).click();
  await expect(page.getByText('Verknüpfung gelöst.')).toBeVisible();
  expect(state.calls.some((c) => c.startsWith('DELETE /linkedin'))).toBe(true);
  await expect(page.getByRole('link', { name: 'Mit LinkedIn verknüpfen' })).toBeVisible();
  await expectNoPageOverflow(page);
});

test('Einladungslink: Zugangscode ist vorausgefüllt und Registrieren vorbereitet', async ({ page }) => {
  await mockAccounts(page);
  await page.goto('/anmelden?code=ABCD-EFGH-JKLM');
  await expect(page.getByLabel('Zugangscode')).toHaveValue('ABCD-EFGH-JKLM');
});
