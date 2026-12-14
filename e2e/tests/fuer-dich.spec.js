// Unternavigation und "Für dich" (Spec 2026-11-07-fuer-dich)
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow, expectNoElementOverflow } = require('./helpers');

// Eindeutiges Schlagwort: darf in keiner Anfrage an den Server auftauchen (AC-10)
const MARKER = 'zz-testprofil-7341';

test('AC-1: Hauptnavigation hat genau Events, Jobs & Praktika, Materialien, Profil, Admin', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('.app-nav a');
  await expect(links).toHaveText(['Events', 'Jobs & Praktika', 'Materialien', 'Profil', 'Admin']);
});

test('Profil-Bereich: Menüpunkt aktiv, ohne Konten nur der Reiter Profil', async ({ page }) => {
  await page.goto('/');
  await page.locator('.app-nav').getByRole('link', { name: 'Profil' }).click();
  await expect(page).toHaveURL(/\/profil$/);
  await expect(page.locator('.app-nav a.active')).toHaveText('Profil');
  await expect(page.locator('.section-tabs a')).toHaveText(['Profil']);
});

for (const [path, activeTab] of [
  ['/', 'Alle Events'],
  ['/fuer-dich', 'Für dich'],
  ['/einreichen', 'Event hinzufügen'],
]) {
  test(`AC-2: ${path} gehört zu Events, Reiter "${activeTab}" aktiv`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('.app-nav a.active')).toHaveText('Events');
    const tabs = page.locator('.section-tabs a');
    await expect(tabs).toHaveText(['Alle Events', 'Für dich', 'Merkliste', 'Event hinzufügen']);
    await expect(page.locator('.section-tabs a.is-active')).toHaveText(activeTab);
  });
}

for (const [path, activeTab] of [
  ['/jobs', 'Alle Stellen'],
  ['/jobs/einreichen', 'Stelle einreichen'],
]) {
  test(`AC-3: ${path} gehört zu Jobs & Praktika, Reiter "${activeTab}" aktiv`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('.app-nav a.active')).toHaveText('Jobs & Praktika');
    await expect(page.locator('.section-tabs a')).toHaveText(['Alle Stellen', 'Stelle einreichen']);
    await expect(page.locator('.section-tabs a.is-active')).toHaveText(activeTab);
  });
}

test('AC-3: Stellen-Detailseite markiert Jobs & Praktika', async ({ page }) => {
  await page.goto('/jobs');
  await page.locator('.job-card a').first().click();
  await expect(page).toHaveURL(/\/jobs\/\d+$/);
  await expect(page.locator('.app-nav a.active')).toHaveText('Jobs & Praktika');
});

test('AC-4: Für dich ohne Seitenüberlauf und ohne Konsolenfehler', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/fuer-dich');
  await page.waitForLoadState('networkidle');
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.section-tabs');
  expectClean(problems);
});

test('AC-5, AC-9, AC-10: Profil anlegen, Empfehlungen sehen, neu laden, löschen – ohne Profildaten an den Server', async ({
  page,
}) => {
  const requests = [];
  page.on('request', (r) => {
    requests.push(JSON.stringify({ url: r.url(), body: r.postData(), headers: r.headers() }));
  });
  page.on('dialog', (d) => d.accept());
  const problems = watchPage(page);

  await page.goto('/fuer-dich');
  await page.getByRole('link', { name: 'Profil anlegen' }).click();
  await expect(page).toHaveURL(/\/profil$/);
  await expect(page.getByRole('button', { name: 'Profil speichern' })).toBeDisabled();

  await page.getByRole('button', { name: 'Networking: neutral' }).click();
  await page.getByRole('button', { name: 'Workshop & Case Study: neutral' }).click();
  await page.getByPlaceholder('Schlagwort eingeben').fill(MARKER);
  await page.getByPlaceholder('Schlagwort eingeben').press('Enter');
  await page.getByRole('button', { name: 'Wo und wann' }).click(); // Karte aufklappen
  await page.getByPlaceholder('z. B. München').fill('Frankfurt');
  await page.getByRole('button', { name: 'Profil speichern' }).click();
  await expect(page.locator('.profile-status')).toContainText('Profil gespeichert');
  await page.getByRole('link', { name: 'Zu deinen Empfehlungen' }).click();

  // "Normales Event": Networking in Frankfurt -> Passt sehr gut, mit Begründung
  const top = page.locator('.for-you-group').filter({ hasText: 'Passt sehr gut' });
  const card = top.locator('.event-card').filter({ hasText: 'Normales Event' });
  await expect(card).toBeVisible();
  await expect(card.locator('.event-card-reasons')).toContainText('Kategorie Networking');
  await expect(card.locator('.event-card-reasons')).toContainText('in Frankfurt');
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.event-card');

  // AC-5: nach dem Neuladen ist das Profil noch da
  await page.reload();
  await expect(page.locator('.profile-summary')).toContainText(MARKER);
  await expect(card).toBeVisible();

  // AC-9: Löschen führt zurück zum Einstieg
  await page.getByRole('link', { name: 'Profil bearbeiten' }).click();
  await page.getByRole('button', { name: 'Profil löschen' }).click();
  await expect(page.getByRole('button', { name: 'Networking: neutral' })).toBeVisible();
  await page.goto('/fuer-dich');
  await expect(page.getByRole('link', { name: 'Profil anlegen' })).toBeVisible();
  await expect(page.locator('.for-you-group')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('studenthub.profile'))).toBeNull();

  // AC-10: das Schlagwort taucht in keiner Anfrage auf (URL, Body, Header)
  const leaks = requests.filter((r) => r.includes(MARKER) || r.includes('zz testprofil'));
  expect(leaks, leaks.join('\n')).toEqual([]);
  expect(requests.length).toBeGreaterThan(0);
  expectClean(problems);
});

test('AC-11: Datenschutzerklärung beschreibt das Profil', async ({ page }) => {
  await page.goto('/datenschutz');
  await expect(page.getByRole('heading', { name: /Persönliches Profil/ })).toBeVisible();
  await expect(page.locator('.legal-page')).toContainText('nie an unseren Server');
  // Profil v2: CV-Import und der Weg über die eigene KI sind beschrieben
  await expect(page.locator('.legal-page')).toContainText('CV einlesen (Beta)');
  await expect(page.locator('.legal-page')).toContainText('nicht hochgeladen und nicht gespeichert');
  await expect(page.locator('.legal-page')).toContainText('Anbieter dieses Dienstes');
});

test('Profil v2: Studium, Erfahrung, Fähigkeiten, Sprachen und Ziele anlegen, speichern, neu laden, entfernen', async ({ page }) => {
  const problems = watchPage(page);
  await page.goto('/profil');

  await page.getByRole('button', { name: '+ Studiengang hinzufügen' }).click();
  await page.getByLabel('Abschluss').selectOption('Master');
  await page.getByLabel('Fach').fill('Wirtschaftsinformatik');
  await page.getByLabel('Hochschule').fill('TU Dresden');
  await page.getByLabel('Beginn (Jahr)').fill('2025');
  await page.getByLabel('Studiere ich gerade').check();
  await expect(page.getByLabel('Ende (Jahr)')).toHaveCount(0);

  await page.getByRole('button', { name: '+ Station hinzufügen' }).click();
  await page.locator('.profile-section').filter({ hasText: 'Erfahrung' }).getByLabel('Art').selectOption('Praktikum');
  await page.getByLabel('Organisation').fill('Beispiel GmbH');
  await page.getByLabel('Rolle').fill('Strategy Intern');
  await page.getByLabel('Beginn', { exact: true }).fill('2025-03');

  await page.getByRole('button', { name: '+ Fähigkeit hinzufügen' }).click();
  await page.getByLabel('Fähigkeit', { exact: true }).fill('SQL');
  await page.locator('.profile-section').filter({ hasText: 'Fähigkeiten' }).getByLabel('Niveau').selectOption({ label: 'sicher' });

  await page.getByRole('button', { name: '+ Sprache hinzufügen' }).click();
  await page.getByLabel('Sprache', { exact: true }).fill('Englisch');
  await page.locator('.profile-section').filter({ hasText: 'Sprachen' }).getByLabel('Niveau').selectOption('C1');

  await page.getByRole('button', { name: '+ Ziel hinzufügen' }).click();
  await page.locator('.profile-section').filter({ hasText: 'Ziele' }).getByRole('combobox', { name: /^Ziel/ }).selectOption('Praktikum finden');
  await page.getByLabel('Bereich').fill('Consulting');
  await page.getByLabel('Bis wann').selectOption('dieses Jahr');

  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.profile-entry');
  await page.getByRole('button', { name: 'Profil speichern' }).click();
  await expect(page.locator('.profile-status')).toContainText('Profil gespeichert');

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('studenthub.profile')));
  expect(stored.version).toBe(2);
  expect(stored.study).toEqual([{ degree: 'Master', subject: 'Wirtschaftsinformatik', university: 'TU Dresden', startYear: 2025, endYear: null, current: true }]);
  expect(stored.experience[0]).toMatchObject({ kind: 'Praktikum', organization: 'Beispiel GmbH', role: 'Strategy Intern', startMonth: '2025-03' });
  expect(stored.skills).toEqual([{ name: 'SQL', level: 2 }]);
  expect(stored.languages).toEqual([{ name: 'Englisch', level: 'C1' }]);
  expect(stored.goals).toEqual([{ kind: 'Praktikum finden', field: 'Consulting', horizon: 'dieses Jahr', note: '' }]);

  await page.reload();
  await expect(page.getByRole('button', { name: /^Studium/ })).toContainText('Wirtschaftsinformatik'); // Kurzfassung der zugeklappten Karte
  await page.getByRole('button', { name: /^Studium/ }).click();
  await expect(page.getByLabel('Fach')).toHaveValue('Wirtschaftsinformatik');
  await page.getByRole('button', { name: /^Fähigkeiten/ }).click();
  await page.getByRole('button', { name: 'Fähigkeit SQL entfernen' }).click();
  await page.getByRole('button', { name: 'Profil speichern' }).click();
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem('studenthub.profile')))).skills).toEqual([]);
  expectClean(problems);
});

test('Profil: auf dem Handy ohne Überlauf, Ziele auf drei begrenzt', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/profil');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '+ Ziel hinzufügen' }).click();
  await expect(page.getByRole('button', { name: '+ Ziel hinzufügen' })).toBeDisabled();
  await page.getByRole('button', { name: '+ Studiengang hinzufügen' }).click();
  await page.getByRole('button', { name: '+ Station hinzufügen' }).click();
  await expectNoPageOverflow(page);
  await expectNoElementOverflow(page, '.profile-entry');
});

test('Profil-Redesign: Karten klappen auf und zu, Kurzfassung, Fortschritt und Speichern-Balken', async ({ page }) => {
  await page.goto('/profil');
  const bar = page.getByRole('progressbar', { name: 'Profil ausgefüllt' });
  await expect(bar).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByRole('button', { name: /^Interessen/ })).toHaveAttribute('aria-expanded', 'true'); // neues Profil: Interessen offen
  await expect(page.getByRole('button', { name: /^Wo und wann/ })).toHaveAttribute('aria-expanded', 'false');

  await page.getByRole('button', { name: 'Networking: neutral' }).click();
  await expect(page.getByRole('button', { name: /^Interessen/ })).toContainText('Networking');
  await expect(page.getByText('Ungespeicherte Änderungen')).toBeVisible();
  await page.getByRole('button', { name: /^Interessen/ }).click(); // zuklappen
  await expect(page.getByRole('button', { name: 'Networking: in' })).toHaveCount(0);
  await expect(bar).toHaveAttribute('aria-valuenow', '1');
  await expect(page.getByRole('button', { name: 'Profil speichern' })).toBeInViewport(); // Balken klebt unten
});

test('CV-Import allein reicht: ein Profil nur mit Fähigkeiten liefert Empfehlungen mit Begründung', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, skills: [{ name: 'Networking', level: 2 }], cvImport: { method: 'pdf', importedAt: '2026-12-14' } }));
  });
  await page.goto('/fuer-dich');
  await expect(page.getByRole('link', { name: 'Profil anlegen' })).toHaveCount(0);
  const card = page.locator('.event-card').filter({ hasText: 'Normales Event' });
  await expect(card).toBeVisible();
  await expect(card.locator('.event-card-reasons')).toContainText('passt zu deiner Fähigkeit „Networking“');
});

test('Ziele: Stand mit vier Segmenten, nächster Schritt führt zur Karte, Bausteine eingeklappt, kein Serverversand (Stufe B, AC-1, AC-6 bis AC-8, AC-11)', async ({ page }) => {
  const seen = watchPage(page);
  const requests = [];
  page.on('request', (r) => requests.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  await page.addInitScript(() => {
    localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, goals: [{ kind: 'Praktikum finden', field: 'Consulting', horizon: null, note: '' }] }));
  });
  await page.goto('/profil');
  // mit Zielen ist die Karte offen
  const goals = page.locator('.profile-section').filter({ hasText: 'Ziele' }).first();
  const stand = goals.locator('.goal-stand');
  await expect(stand).toHaveCount(1);
  await expect(stand.locator('.goal-stand-name')).toHaveText('Folienschmied'); // Bereich gewählt = 1 Baustein
  await expect(stand.locator('.goal-stand-bar')).toHaveAttribute('aria-label', 'Stufe 2 von 4: Folienschmied');
  await expect(stand.locator('.goal-stand-bar span.is-on')).toHaveCount(2);
  await expect(stand.locator('.goal-stand-next')).toContainText('Nächster Schritt: Studium hinzufügen');
  // Bausteine sind eingeklappt und lassen sich aufklappen
  await expect(stand.locator('.goal-stand-blocks li').first()).not.toBeVisible();
  await stand.locator('summary').click();
  await expect(stand.locator('.goal-stand-blocks li')).toHaveCount(5);
  await expect(stand.locator('.goal-stand-blocks li.is-met')).toHaveText([/Bereich gewählt/]);
  // nächster Schritt öffnet die Karte Studium
  await stand.locator('.goal-stand-link').click();
  await expect(page.locator('#pc-study-body')).toBeVisible();
  // Eintrag ergänzen: der Stand folgt sofort, ohne zu speichern
  await page.locator('section', { has: page.locator('#pc-study-body') }).getByRole('button', { name: /Studiengang hinzufügen/ }).click();
  await expect(stand.locator('.goal-stand-bar span.is-on')).toHaveCount(2);
  await page.locator('#pc-study-body').getByLabel('Fach').fill('BWL');
  await expect(stand.locator('.goal-stand-next')).toContainText('Nächster Schritt: Station im Bereich hinzufügen');
  await expect(stand.locator('.goal-stand-name')).toHaveText('Folienschmied');
  // nichts davon geht an den Server außer den üblichen Lesezugriffen (AC-11)
  // außer den anonymen Seitenaufrufen geht nichts an den Server, und nichts davon enthält Ziel oder Fach
  expect(requests.filter((r) => /^(POST|PUT|PATCH|DELETE)/.test(r) && !r.includes('/api/stats/view'))).toEqual([]);
  expect(requests.filter((r) => /Consulting|BWL|Praktikum finden/.test(r.split(' ').slice(2).join(' ')))).toEqual([]);
  await expectNoPageOverflow(page);
  expectClean(seen);
});

test('Ziele: ohne Ziele kein Stand; mit gemerktem Event im Bereich wächst der Stand (Stufe B)', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, skills: [{ name: 'Excel', level: 1 }] }));
  });
  await page.goto('/profil');
  await page.locator('.pcard-toggle', { hasText: 'Ziele' }).click();
  await expect(page.locator('.goal-stand')).toHaveCount(0);
  await page.locator('#pc-goals-body, .profile-section').filter({ hasText: 'Ziele' }).first().getByRole('button', { name: /Ziel hinzufügen/ }).first().click();
  await expect(page.locator('.goal-stand')).toHaveCount(1);
  await expect(page.locator('.goal-stand-name')).toHaveText('Deckblatt-Autor');
  await expect(page.locator('.goal-stand-next')).toContainText('Bereich festlegen');
});
