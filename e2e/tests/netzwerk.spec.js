// Vernetzen und Rangliste (Vision Stufe F). Schnittstellen nachgebildet; echte Logik: server/test/connections.test.js.
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function mock(page, { loggedIn = true } = {}) {
  const st = { calls: [], data: { connected: [{ publicId: 'aaaaaaaaaaaa', displayName: 'Ben', level: 2 }], incoming: [{ publicId: 'bbbbbbbbbbbb', displayName: 'Cara', level: 1 }], outgoing: [] }, conn: 'none', boards: [] };
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
  await page.route('**/api/auth/me', (r) => (loggedIn ? json(r, { email: 'a@example.com', origin: 'Test', createdAt: 1, lastLoginAt: 2 }) : json(r, { error: 'x' }, 401)));
  // Profil und Merkliste im Konto (lib/profile/sync.js): leeres Konto, Speichern wird bestätigt
  await page.route('**/api/me/data/*', (r) => (r.request().method() === 'PUT' ? json(r, { ok: true, updatedAt: 1 }) : json(r, { data: null, updatedAt: null })));
  await page.route('**/api/me/visibility', (r) => json(r, { askedAt: 1, showProfile: true, showAttendance: false, showLeaderboard: true, hasProfile: true, profile: null }));
  await page.route('**/api/me/attendance', (r) => json(r, { items: [] }));
  await page.route('**/api/me/stats', (r) => json(r, { attended: 0, going: 0, xp: 0, level: 1, from: 0, to: 25, intoLevel: 0, span: 25, byCategory: [], byMonth: [] }));
  await page.route('**/api/me/connections', (r) => json(r, st.data));
  await page.route('**/api/me/connections/*/accept', (r) => {
    st.calls.push('accept');
    st.data = { ...st.data, connected: [...st.data.connected, ...st.data.incoming], incoming: [] };
    return json(r, { status: 'connected', awarded: 5 });
  });
  await page.route(/\/api\/me\/connections\/[a-z0-9]{12}$/, (r) => {
    if (r.request().method() === 'POST') {
      st.calls.push('connect');
      st.conn = 'pending_out';
      return json(r, { status: 'pending_out', awarded: 0 });
    }
    return json(r, { status: 'none' });
  });
  await page.route('**/api/me/leaderboard?*', (r) => {
    st.boards.push(new URL(r.request().url()).search);
    return json(r, { scope: 'alle', period: 'woche', entries: [{ rank: 1, publicId: 'aaaaaaaaaaaa', displayName: 'Ben', level: 2, xp: 40, self: false }, { rank: 2, publicId: 'cccccccccccc', displayName: 'Ich selbst', level: 1, xp: 15, self: true }], me: { rank: 2, xp: 15 } });
  });
  await page.route('**/api/me/profiles/dddddddddddd', (r) => json(r, { publicId: 'dddddddddddd', displayName: 'Dora', bio: '', styleType: null, studySubject: '', city: '', goalKinds: [], level: 1, attended: null, self: false, connection: st.conn }));
  return st;
}

test('ohne Konto: kein Netzwerk-Menü, keine Anfragen an /api/me', async ({ page }) => {
  const calls = [];
  page.on('request', (r) => r.url().includes('/api/me/') && calls.push(r.url()));
  await mock(page, { loggedIn: false });
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('link', { name: 'Netzwerk' })).toHaveCount(0);
  expect(calls).toEqual([]);
});

test('Kontakte: Anfrage annehmen gibt XP, Rangliste mit eigenem Rang', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('link', { name: 'Netzwerk' }).click();
  await expect(page.getByRole('heading', { name: 'Anfragen an dich (1)' })).toBeVisible();
  await expect(page.locator('.app-nav a.active')).toHaveText('Netzwerk');
  await page.getByRole('button', { name: 'Annehmen' }).click();
  await expect(page.getByText('Vernetzt · +5 XP')).toBeVisible();
  expect(st.calls).toContain('accept');
  await expectNoPageOverflow(page);
  await page.getByRole('link', { name: 'Rangliste' }).click();
  await expect(page.getByText('Dein Rang: 2 (15 XP)')).toBeVisible();
  await page.getByRole('button', { name: 'Gesamt' }).click();
  await page.getByRole('button', { name: 'Meine Gruppe' }).click();
  await expect.poll(() => st.boards.at(-1)).toBe('?scope=gruppe&period=gesamt');
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Profilseite: Vernetzen sendet die Anfrage', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk/profil/dddddddddddd');
  await page.getByRole('button', { name: 'Vernetzen' }).click();
  await expect(page.getByText('Anfrage gesendet').first()).toBeVisible();
  expect(st.calls).toEqual(['connect']);
  expectClean(problems);
});
