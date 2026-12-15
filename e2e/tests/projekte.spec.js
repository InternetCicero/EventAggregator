// Projekte und Empfehlungen (Vision Stufe G). Schnittstellen nachgebildet; echte Logik: server/test/projects.test.js.
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const PROJECT = { id: 7, title: 'Marktstudie Mensa', description: 'Wir werten gemeinsam eine Umfrage aus.', category: 'Data', format: 'online', city: '', skills: ['Excel'], maxMembers: 4, status: 'open', members: 1, owner: { publicId: 'oooooooooooo', displayName: 'Olga' }, createdAt: 1, completedAt: null, mine: null, hidden: false };

async function mock(page) {
  const st = { posts: [], applied: false, created: null, reports: [] };
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
  await page.route('**/api/auth/me', (r) => json(r, { email: 'a@example.com', origin: 'Test', createdAt: 1, lastLoginAt: 2 }));
  // Profil und Merkliste im Konto (lib/profile/sync.js): leeres Konto, Speichern wird bestätigt
  await page.route('**/api/me/data/*', (r) => (r.request().method() === 'PUT' ? json(r, { ok: true, updatedAt: 1 }) : json(r, { data: null, updatedAt: null })));
  await page.route('**/api/me/visibility', (r) => json(r, { askedAt: 1, showProfile: true, showAttendance: false, showLeaderboard: false, hasProfile: true, profile: null }));
  await page.route('**/api/me/projects?*', (r) => json(r, { items: [{ ...PROJECT, mine: st.applied ? 'applied' : null }] }));
  await page.route('**/api/me/projects', (r) => {
    st.created = JSON.parse(r.request().postData());
    return json(r, { id: 7 }, 201);
  });
  await page.route('**/api/me/projects/7', (r) =>
    json(r, { ...PROJECT, mine: st.applied ? 'applied' : null, team: [{ publicId: 'oooooooooooo', displayName: 'Olga', role: 'owner', confirmed: false }], confirmedByMe: false, canConfirm: false, canApply: !st.applied, candidates: [] }),
  );
  await page.route('**/api/me/projects/7/apply', (r) => {
    st.applied = true;
    st.posts.push('apply');
    return json(r, { ok: true });
  });
  await page.route('**/api/me/reports', (r) => {
    st.reports.push(JSON.parse(r.request().postData()));
    return json(r, { ok: true });
  });
  await page.route('**/api/me/recommendations', (r) =>
    json(r, { received: [{ id: 1, projectId: 7, projectTitle: 'Marktstudie Mensa', authorName: 'Olga', text: 'Sehr zuverlässig und klar im Ergebnis.', status: 'pending' }], written: [] }),
  );
  await page.route('**/api/me/recommendations/1/approve', (r) => {
    st.posts.push('approve');
    return json(r, { ok: true });
  });
  await page.route('**/api/me/attendance', (r) => json(r, { items: [] }));
  await page.route('**/api/me/stats', (r) => json(r, { attended: 0, going: 0, xp: 0, level: 1, from: 0, to: 25, intoLevel: 0, span: 25, byCategory: [], byMonth: [] }));
  return st;
}

test('Projekte: Liste, Bewerben, Melden, ohne Überlauf', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk/projekte');
  await expect(page.getByRole('heading', { name: 'Marktstudie Mensa' })).toBeVisible();
  await expect(page.locator('.app-nav a.active')).toHaveText('Netzwerk');
  await expectNoPageOverflow(page);
  await page.getByRole('link', { name: 'Marktstudie Mensa' }).click();
  await page.getByRole('button', { name: 'Mitmachen' }).click();
  await expect(page.getByText('Beworben. Der Inhaber entscheidet.')).toBeVisible();
  expect(st.posts).toEqual(['apply']);
  await page.getByRole('button', { name: 'Melden' }).click();
  await page.getByRole('button', { name: 'Spam oder Werbung' }).click();
  await expect(page.getByText('Danke, die Meldung ist angekommen.')).toBeVisible();
  expect(st.reports[0]).toEqual({ kind: 'project', id: '7', reason: 'spam' });
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Projekt starten sendet die Felder im erwarteten Format', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk/projekte');
  await page.getByRole('button', { name: 'Projekt starten' }).click();
  await page.getByLabel(/Titel/).fill('Neues Vorhaben');
  await page.getByLabel(/Worum geht es/).fill('Wir bauen gemeinsam eine kleine Lern-App.');
  await page.getByLabel(/Gesuchte Fähigkeiten/).fill('React, Design');
  await page.getByRole('button', { name: 'Projekt veröffentlichen' }).click();
  await expect(page).toHaveURL(/\/netzwerk\/projekte\/7$/);
  expect(st.created).toMatchObject({ title: 'Neues Vorhaben', skills: ['React', 'Design'], maxMembers: 4, category: 'Data', format: 'online' });
  expectClean(problems);
});

test('Empfehlungen: Freigeben', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk/empfehlungen');
  await expect(page.getByText('wartet auf deine Freigabe')).toBeVisible();
  await page.getByRole('button', { name: 'Freigeben' }).click();
  expect(st.posts).toContain('approve');
  await expectNoPageOverflow(page);
  expectClean(problems);
});
