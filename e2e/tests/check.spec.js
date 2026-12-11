const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow, expectNoElementOverflow } = require('./helpers');

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const EVENTS = [
  { id: 31, title: 'Hack Nacht München', category: 'Hackathon', format: 'onsite', start_date: `${day(5)}T18:00`, location: 'München', source: 'manual', tags: ['coding'] },
  { id: 32, title: 'Beratungs-Abend Hamburg', category: 'Consulting', format: 'onsite', start_date: `${day(6)}T18:00`, location: 'Hamburg', source: 'manual', tags: [] },
];

// Antworten, die zum Typ "Techie" führen (offen, lernen, intensiv)
const TECHIE = {
  group: 'Mittelgroß',
  mode: 'Workshop zum Mitmachen',
  pace: '24-Stunden-Hackathon',
  frame: 'Gründerszene',
  branches: ['Start-ups & Venture Capital'],
  goal: 'Etwas Neues lernen',
  format: 'Lieber vor Ort',
  city: 'München',
  horizon: 'Die nächsten 30 Tage',
};

let requests;
test.beforeEach(async ({ page }) => {
  requests = [];
  page.on('request', (r) => requests.push({ method: r.method(), url: r.url(), body: r.postData() || '' }));
  await page.route(/\/api\/events(\?.*)?$/, (route) => route.fulfill({ json: EVENTS }));
});

const pick = (page, label) => page.locator('.check-option', { hasText: label }).first().click();
const progress = (page, n) => expect(page.getByText(`Frage ${n} von 9`)).toBeVisible();
const profile = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('studenthub.profile')));

async function runCheck(page, a = TECHIE) {
  await page.goto('/fuer-dich/check');
  await progress(page, 1);
  await pick(page, a.group);
  await progress(page, 2);
  await pick(page, a.mode);
  await progress(page, 3);
  await pick(page, a.pace);
  await progress(page, 4);
  await pick(page, a.frame);
  await progress(page, 5);
  for (const b of a.branches) await pick(page, b);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await progress(page, 6);
  await pick(page, a.goal);
  await progress(page, 7);
  await pick(page, a.format);
  await progress(page, 8);
  await pick(page, a.city);
  await progress(page, 9);
  await pick(page, a.horizon);
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Arbeitsstil-Check');
}

test('Check durchlaufen: Typ, Vorschlag, Profil gespeichert, Empfehlungen (AC-1, AC-3, AC-6)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/fuer-dich');
  await page.getByRole('link', { name: 'Check starten' }).click();
  await expect(page).toHaveURL(/\/fuer-dich\/check$/);
  await runCheck(page);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Techie');
  await expect(page.locator('.check-axis')).toHaveCount(3);
  for (const text of ['Hackathon', 'Start-up & Venture Capital', 'Stadt München', 'nächste 30 Tage', 'vor Ort']) {
    await expect(page.locator('.check-chip', { hasText: text }).first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Ins Profil übernehmen' }).click();

  await expect(page).toHaveURL(/\/fuer-dich$/);
  await expect(page.getByText('Dein Typ: Techie')).toBeVisible();
  await expect(page.locator('.event-card-title', { hasText: 'Hack Nacht München' })).toBeVisible();
  const p = await profile(page);
  expect(p.style.type).toBe('techie');
  expect(p.cities.primary).toBe('München');
  expect(p.horizonDays).toBe(30);
  expect(p.formats).toEqual(['onsite']);
  expect(p.acceptOnline).toBe(false);
  expect(p.categories).toEqual(expect.arrayContaining(['Hackathon', 'Start-up & Venture Capital', 'Workshop & Case Study']));
  expectClean(problems);
});

test('Nichts aus dem Check geht an den Server (AC-7)', async ({ page }) => {
  await runCheck(page);
  await page.getByRole('button', { name: 'Ins Profil übernehmen' }).click();
  await expect(page).toHaveURL(/\/fuer-dich$/);
  const leaks = requests.filter((r) => /techie|hackathon|praktikum|m%c3%bcnchen|münchen|studenthub\.profile/i.test(decodeURIComponent(r.url) + r.body));
  expect(leaks).toEqual([]);
  expect(requests.filter((r) => r.method !== 'GET' && !r.url.includes('/api/stats/'))).toEqual([]);
  expect(requests.filter((r) => !new URL(r.url).hostname.startsWith('localhost'))).toEqual([]);
});

test('Tastatur: Pfeiltasten wählen ohne Weiterrutschen, Weiter und Zurück (AC-1)', async ({ page }) => {
  await page.goto('/fuer-dich/check');
  const next = page.getByRole('button', { name: 'Weiter' });
  await expect(next).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Zurück' })).toBeDisabled();
  await page.locator('.check-option input').first().focus();
  await page.keyboard.press('ArrowDown');
  await progress(page, 1); // per Tastatur kein automatisches Weiter
  await expect(next).toBeEnabled();
  await next.click();
  await progress(page, 2);
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
  await page.getByRole('button', { name: 'Zurück' }).click();
  await progress(page, 1);
  // gewählte Antwort bleibt erhalten
  await expect(page.locator('.check-option.is-selected')).toHaveCount(1);
});

test('Abgewähltes wird nicht übernommen (AC-4)', async ({ page }) => {
  await runCheck(page);
  await page.locator('.check-chip', { hasText: 'Hackathon' }).click();
  await page.locator('.check-chip', { hasText: 'Stadt München' }).click();
  await page.getByRole('button', { name: 'Ins Profil übernehmen' }).click();
  await expect(page).toHaveURL(/\/fuer-dich$/);
  const p = await profile(page);
  expect(p.categories).not.toContain('Hackathon');
  expect(p.cities.primary).toBe('');
});

test('Bestehendes Profil: Zusammenführen als Standard, Ersetzen wählbar (AC-5)', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('studenthub.profile')) {
      localStorage.setItem('studenthub.profile', JSON.stringify({ version: 1, categories: ['Consulting'], excludedCategories: [], keywords: ['case'], cities: { primary: 'Wien', secondary: '' }, acceptOnline: true, formats: [], horizonDays: 90, updatedAt: '2026-11-01' }));
    }
  });
  await runCheck(page);
  await expect(page.getByLabel(/Zusammenführen/)).toBeChecked();
  await page.getByRole('button', { name: 'Ins Profil übernehmen' }).click();
  await expect(page).toHaveURL(/\/fuer-dich$/);
  let p = await profile(page);
  expect(p.keywords).toEqual(['case']);
  expect(p.cities).toEqual({ primary: 'Wien', secondary: 'München' });
  expect(p.categories).toEqual(expect.arrayContaining(['Consulting', 'Hackathon']));

  // zweiter Durchlauf mit Ersetzen
  await runCheck(page);
  await page.getByLabel(/Ersetzen/).check();
  await page.getByRole('button', { name: 'Ins Profil übernehmen' }).click();
  await expect(page).toHaveURL(/\/fuer-dich$/);
  p = await profile(page);
  expect(p.keywords).toEqual([]);
  expect(p.cities).toEqual({ primary: 'München', secondary: '' });
  expect(p.categories).not.toContain('Consulting');
});

test('Profil löschen entfernt auch den Typ; der Check steht wieder zur Wahl (AC-6)', async ({ page }) => {
  await runCheck(page);
  await page.getByRole('button', { name: 'Ins Profil übernehmen' }).click();
  await expect(page.getByText('Dein Typ: Techie')).toBeVisible();
  page.on('dialog', (d) => d.accept());
  await page.getByRole('link', { name: 'Profil bearbeiten' }).click();
  await expect(page).toHaveURL(/\/profil$/);
  await page.getByRole('button', { name: /Profil löschen/ }).click();
  await expect(page.locator('.profile-status')).toContainText('Profil gelöscht');
  await page.goto('/fuer-dich');
  await expect(page.getByText('Dein Typ:')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Check starten' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('studenthub.profile'))).toBeNull();
});

test('Gesperrter Speicher: verständlicher Hinweis statt Fehler', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('gesperrt'); } });
  });
  await runCheck(page);
  await page.getByRole('button', { name: 'Ins Profil übernehmen' }).click();
  await expect(page.getByText('erlaubt kein Speichern')).toBeVisible();
  await expect(page).toHaveURL(/\/fuer-dich\/check$/);
});

test('Andere Stadt per Auswahlfeld, Überall möglich (AC-1)', async ({ page }) => {
  await runCheck(page, { ...TECHIE, city: 'Überall' });
  await page.getByRole('button', { name: 'Ins Profil übernehmen' }).click();
  expect((await profile(page)).cities.primary).toBe('');

  await page.goto('/fuer-dich/check');
  for (const [i, label] of [TECHIE.group, TECHIE.mode, TECHIE.pace, TECHIE.frame].entries()) {
    await progress(page, i + 1);
    await pick(page, label);
  }
  await progress(page, 5);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await progress(page, 6);
  await pick(page, TECHIE.goal);
  await progress(page, 7);
  await pick(page, TECHIE.format);
  await progress(page, 8);
  await page.getByLabel('Andere Stadt').selectOption('Leipzig');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await progress(page, 9);
  await pick(page, TECHIE.horizon);
  await expect(page.locator('.check-chip', { hasText: 'Stadt Leipzig' })).toBeVisible();
});

test('Kein Überlauf, Touch-Ziele mindestens 44 px, keine Konsolenfehler (AC-17)', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/fuer-dich/check');
  await progress(page, 1);
  await expectNoPageOverflow(page);
  for (const b of await page.locator('.check-nav button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  for (const o of await page.locator('.check-option').all()) expect((await o.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await expectNoElementOverflow(page, '.check-step');

  await runCheck(page);
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.check-result');
  for (const c of await page.locator('.check-chip').all()) expect((await c.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expectClean(problems);
});
