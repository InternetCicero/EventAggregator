// Zusage, "war dabei", XP, Statistik (Vision Stufe C). Die Konten-Schnittstellen sind nachgebildet;
// die echte Serverlogik prüfen die Server-Tests (server/test/attendance.test.js).
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const today = new Date();
const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const EVENT = { id: 4711, title: 'Mock-Event heute', description: '', category: 'Networking', format: 'onsite', location: 'Berlin', start_date: `${iso}T18:00`, end_date: null, tags: [], source: 'manual' };

async function mock(page, { loggedIn = true } = {}) {
  const state = { items: [], puts: [], xp: 0 };
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
  await page.route('**/api/events?*', (r) => json(r, [EVENT]));
  await page.route('**/api/events', (r) => (r.request().method() === 'GET' ? json(r, [EVENT]) : r.continue()));
  await page.route('**/api/auth/me', (r) => (loggedIn ? json(r, { email: 'a@example.com', origin: 'Test', createdAt: 1, lastLoginAt: 2 }) : json(r, { error: 'x' }, 401)));
  // Profil und Merkliste im Konto (lib/profile/sync.js): leeres Konto, Speichern wird bestätigt
  await page.route('**/api/me/data/*', (r) => (r.request().method() === 'PUT' ? json(r, { ok: true, updatedAt: 1 }) : json(r, { data: null, updatedAt: null })));
  const stats = () => ({ attended: state.items.filter((i) => i.status === 'attended').length, going: state.items.filter((i) => i.status === 'going').length, xp: state.xp, level: 1, from: 0, to: 25, intoLevel: state.xp, span: 25, byCategory: [{ category: 'Networking', count: 1 }], byMonth: [{ month: iso.slice(0, 7), count: 1 }] });
  await page.route('**/api/me/visibility', (r) => json(r, { askedAt: 1, showProfile: false, showAttendance: false, showLeaderboard: false, hasProfile: false, profile: null }));
  await page.route('**/api/me/stats', (r) => json(r, stats()));
  await page.route('**/api/me/attendance', (r) => json(r, { items: state.items }));
  await page.route('**/api/me/attendance/*', async (route) => {
    const req = route.request();
    if (req.method() === 'DELETE') {
      state.items = [];
      return route.fulfill({ status: 204 });
    }
    const body = JSON.parse(req.postData());
    state.puts.push(body);
    const awarded = body.status === 'attended' ? (body.proof ? 15 : 10) : 0;
    state.xp += awarded;
    state.items = [{ eventId: EVENT.id, status: body.status, proof: body.proof || null, title: EVENT.title, start: EVENT.start_date, category: 'Networking' }];
    return json(route, { ok: true, awarded, status: body.status, stats: stats() });
  });
  return state;
}

test('ohne Konto: Hinweis statt Buttons, keine Anfragen an /api/me', async ({ page }) => {
  const calls = [];
  page.on('request', (r) => r.url().includes('/api/me/') && calls.push(r.url()));
  await mock(page, { loggedIn: false });
  await page.goto('/');
  await expect(page.getByText('Mit Konto Teilnahmen eintragen')).toBeVisible();
  await expect(page.getByRole('button', { name: 'War dabei' })).toHaveCount(0);
  expect(calls).toEqual([]);
});

test('Zusage ohne XP, "war dabei" mit Nachweis gibt XP und hakt verknüpften Schritt ab', async ({ page }) => {
  const problems = watchPage(page);
  const state = await mock(page);
  await page.addInitScript((id) => {
    if (localStorage.getItem('studenthub.profile')) return;
    localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, keywords: ['x'], goals: [{ kind: 'Netzwerk aufbauen', steps: [{ text: 'Zum Event gehen', done: false, eventId: id }] }] }));
  }, EVENT.id);
  await page.goto('/');
  const card = page.locator('.event-card', { hasText: EVENT.title });
  await card.getByRole('button', { name: 'Ich gehe hin' }).click();
  await expect(card.getByRole('button', { name: /✓ Ich gehe hin/ })).toBeVisible();
  expect(state.xp).toBe(0);
  await card.getByRole('button', { name: 'War dabei' }).click();
  await card.getByLabel(/Nachweis/).fill('Zusage per Mail vom 3.12.');
  await card.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(card.getByText('+15 XP')).toBeVisible();
  await expect(card.getByText('✓ War dabei')).toBeVisible();
  expect(state.puts.at(-1)).toEqual({ status: 'attended', proof: 'Zusage per Mail vom 3.12.' });
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('studenthub.profile')));
  expect(profile.goals[0].steps[0].done).toBe(true);
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Seiten Zusagen und Statistik zeigen Level und Themen ohne Überlauf', async ({ page }) => {
  const problems = watchPage(page);
  const state = await mock(page);
  state.items = [{ eventId: EVENT.id, status: 'attended', proof: null, title: EVENT.title, start: EVENT.start_date, category: 'Networking' }];
  state.xp = 10;
  await page.goto('/zusagen');
  await expect(page.getByRole('heading', { name: 'War dabei (1)' })).toBeVisible();
  await expect(page.locator('.app-nav a.active')).toHaveText('Gemerkt');
  await expectNoPageOverflow(page);
  await page.goto('/statistik');
  await expect(page.getByRole('heading', { name: 'Level 1' })).toBeVisible();
  await expect(page.getByText('10 XP · noch 15 bis Level 2')).toBeVisible();
  await expect(page.getByText('Networking')).toBeVisible();
  await expectNoPageOverflow(page);
  expectClean(problems);
});
