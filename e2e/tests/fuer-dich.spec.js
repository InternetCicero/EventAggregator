// Unternavigation und "Für dich" (Spec 2026-11-07-fuer-dich)
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow, expectNoElementOverflow } = require('./helpers');

// Eindeutiges Schlagwort: darf in keiner Anfrage an den Server auftauchen (AC-10)
const MARKER = 'zz-testprofil-7341';

test('AC-1: Hauptnavigation hat genau Für dich, Gemerkt und Ich (Netzwerk erst mit Konto)', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('.app-nav a');
  await expect(links).toHaveText(['Für dich', 'Gemerkt', 'Ich']);
});

test('Ich-Bereich: Menüpunkt aktiv, ohne Konten nur der Reiter Profil', async ({ page }) => {
  await page.goto('/');
  await page.locator('.app-nav').getByRole('link', { name: 'Ich', exact: true }).click();
  await expect(page).toHaveURL(/\/profil$/);
  await expect(page.locator('.app-nav a.active')).toHaveText('Ich');
  await expect(page.locator('.section-tabs a')).toHaveText(['Profil']);
});

const DISCOVER = ['Für dich', 'Events', 'Jobs & Praktika', 'Materialien'];
for (const [path, activeTab] of [
  ['/fuer-dich', 'Für dich'],
  ['/entdecken', 'Für dich'], // alte Adresse leitet um
  ['/', 'Events'],
  ['/jobs', 'Jobs & Praktika'],
  ['/materialien', 'Materialien'],
]) {
  test(`AC-2: ${path} gehört zu Für dich, Reiter "${activeTab}" aktiv`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('.app-nav a.active')).toHaveText('Für dich');
    await expect(page.locator('.section-tabs a')).toHaveText(DISCOVER);
    await expect(page.locator('.section-tabs a.is-active')).toHaveText(activeTab);
  });
}

test('AC-3: Stellen-Detailseite markiert Jobs & Praktika', async ({ page }) => {
  await page.goto('/jobs');
  await page.locator('.job-card a').first().click();
  await expect(page).toHaveURL(/\/jobs\/\d+$/);
  await expect(page.locator('.app-nav a.active')).toHaveText('Für dich');
});

test('Plus-Menü: Event hinzufügen und Stelle einreichen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Neu hinzufügen' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Event hinzufügen', 'Stelle einreichen']);
  await page.getByRole('menuitem', { name: 'Event hinzufügen' }).click();
  await expect(page).toHaveURL(/\/einreichen$/);
  await expect(page.locator('.app-nav a.active')).toHaveText('Für dich');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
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
  await expect(page.locator('.for-you-group').filter({ hasText: 'Passt sehr gut' })).toHaveCount(0);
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
  await expect(page.locator('.legal-page')).toContainText('nicht an unseren Server übertragen');
  // Profil v2: CV-Import und der Weg über die eigene KI sind beschrieben
  await expect(page.locator('.legal-page')).toContainText('CV einlesen (Beta)');
  await expect(page.locator('.legal-page')).toContainText('nicht hochgeladen und nicht gespeichert');
  await expect(page.locator('.legal-page')).toContainText('Anbieter dieses Dienstes');
  // Ziele und Schritte
  await expect(page.locator('.legal-page')).toContainText('Ziele und Schritte:');
  await expect(page.locator('.legal-page')).toContainText('nur aus Ihren abgehakten Schritten in Ihrem Browser berechnet');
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

test('Ziele mit Schritten: Ideen, eigener Schritt, abhaken, Stand, Hauptziel, speichern und neu laden (Stufe B, AC-1 bis AC-4, AC-15, AC-16)', async ({ page }) => {
  const seen = watchPage(page);
  const posts = [];
  page.on('request', (r) => r.method() !== 'GET' && !r.url().includes('/api/stats/view') && posts.push(`${r.method()} ${r.url()}`));
  await page.addInitScript(() => {
    if (!localStorage.getItem('studenthub.profile')) {
      localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, categories: ['Networking'], goals: [{ kind: 'Praktikum finden', field: 'Consulting', horizon: null, note: '' }, { kind: 'Gründen', field: '', horizon: null, note: '' }] }));
    }
  });
  await page.goto('/profil');
  const entries = page.locator('.profile-entry');
  const first = entries.nth(0);
  // ohne Schritte: Hinweis, Ideen offen, keine Stufe
  await expect(first.locator('.goal-steps')).toContainText('Noch keine Schritte');
  await expect(first.locator('.goal-stand-name')).toHaveCount(0);
  await expect(first.locator('.goal-ideas')).toHaveAttribute('open', '');
  // Hauptziel-Markierung
  await expect(first.locator('.goal-main-tag')).toHaveText('Hauptziel');
  // Idee übernehmen
  await first.getByRole('button', { name: '+ Lebenslauf auf den Wunschbereich zuschneiden' }).click();
  await expect(first.locator('.goal-step-list li')).toHaveCount(1);
  await expect(first.locator('.goal-stand-name')).toHaveText('Deckblatt-Autor');
  await expect(first.locator('.goal-step-tag')).toHaveText('nächster Schritt');
  // dieselbe Idee wird nicht erneut angeboten
  await expect(first.getByRole('button', { name: '+ Lebenslauf auf den Wunschbereich zuschneiden' })).toHaveCount(0);
  // eigener Schritt per Enter legt nur den Schritt an (kein Speichern des Profils)
  await first.getByLabel('Eigener Schritt').fill('3 Fallstudien üben');
  await first.getByLabel('Eigener Schritt').press('Enter');
  await expect(first.locator('.goal-step-list li')).toHaveCount(2);
  await expect(page.locator('.profile-savebar')).toBeVisible();
  // abhaken: 1 von 2 = 50 % -> Storyline-Stratege, bei weniger als 3 Schritten höchstens Stufe 3
  await first.getByRole('checkbox', { name: /Lebenslauf auf den Wunschbereich/ }).check();
  await expect(first.locator('.goal-stand-name')).toHaveText('Storyline-Stratege');
  await expect(first.locator('.goal-stand-bar')).toHaveAttribute('aria-label', /Stufe 3 von 4: Storyline-Stratege, 1 von 2 Schritten erledigt/);
  await first.getByRole('checkbox', { name: /3 Fallstudien/ }).check();
  await expect(first.locator('.goal-stand-name')).toHaveText('Storyline-Stratege'); // noch nur 2 Schritte
  await first.getByRole('checkbox', { name: /3 Fallstudien/ }).uncheck(); // zurücknehmen
  await expect(first.locator('.goal-step-tag')).toContainText('nächster Schritt');
  // zweites Ziel zum Hauptziel machen
  await entries.nth(1).getByRole('button', { name: 'Als Hauptziel festlegen' }).click();
  await expect(entries.nth(0).locator('.goal-main-tag')).toHaveText('Hauptziel');
  await expect(entries.nth(0).getByRole('combobox', { name: /^Ziel/ })).toHaveValue('Gründen');
  // speichern, neu laden: Schritte und Reihenfolge bleiben
  await page.getByRole('button', { name: /Profil speichern/ }).click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('studenthub.profile')));
  expect(stored.goals.map((g) => g.kind)).toEqual(['Gründen', 'Praktikum finden']);
  expect(stored.goals[1].steps).toEqual([{ text: 'Lebenslauf auf den Wunschbereich zuschneiden', done: true }, { text: '3 Fallstudien üben', done: false }]);
  await page.reload();
  await expect(page.locator('.profile-entry').nth(1).locator('.goal-step-list li')).toHaveCount(2);
  await expectNoPageOverflow(page);
  expect(posts).toEqual([]); // nichts außer anonymen Seitenaufrufen geht an den Server
  expectClean(seen);
});

test('Ziele mit Schritten: bearbeiten, umsortieren, entfernen, Obergrenze 8', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('studenthub.profile')) {
      localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, categories: ['Networking'], goals: [{ kind: 'Sonstiges', field: '', horizon: null, note: '', steps: [{ text: 'Eins', done: false }, { text: 'Zwei', done: false }, { text: 'Drei', done: false }] }] }));
    }
  });
  await page.goto('/profil');
  const entry = page.locator('.profile-entry').first();
  await entry.locator('.goal-edit summary').click();
  await entry.getByRole('button', { name: 'Schritt 1 nach unten' }).click();
  await expect(entry.locator('.goal-step-list li').first()).toContainText('Zwei');
  await entry.getByLabel('Schritt 1', { exact: true }).fill('Zwei geändert');
  await expect(entry.locator('.goal-step-list li').first()).toContainText('Zwei geändert');
  await entry.getByRole('button', { name: 'Schritt 3 entfernen' }).click();
  await expect(entry.locator('.goal-step-list li')).toHaveCount(2);
  // bis zur Obergrenze auffüllen
  for (let i = 0; i < 6; i++) {
    await entry.getByLabel('Eigener Schritt').fill(`Weiterer ${i}`);
    await entry.getByRole('button', { name: '+ Schritt hinzufügen' }).click();
  }
  await expect(entry.locator('.goal-step-list li')).toHaveCount(8);
  await expect(entry.getByText('Höchstens 8 Schritte.')).toBeVisible();
  await expect(entry.getByLabel('Eigener Schritt')).toBeDisabled();
  // acht erledigt = Dirigent der Decks
  const boxes = entry.getByRole('checkbox');
  for (let i = 0; i < 8; i++) await boxes.nth(i).check();
  await expect(entry.locator('.goal-stand-name')).toHaveText('Dirigent der Decks');
});

test('Schritte mit der eigenen KI: Prompt ohne Profildaten, Antwort prüfen, auswählen, übernehmen, nichts geht an den Server (Stufe B, AC-5 bis AC-7)', async ({ page }) => {
  const seen = watchPage(page);
  const requests = [];
  page.on('request', (r) => requests.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  await page.addInitScript(() => {
    if (!localStorage.getItem('studenthub.profile')) {
      localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, categories: ['Networking'], study: [{ degree: 'Bachelor', subject: 'Zz-Fachtest', university: 'Uni X', startYear: 2024, endYear: null, current: true }], skills: [{ name: 'Zz-Skilltest', level: 2 }], goals: [{ kind: 'Praktikum finden', field: 'Consulting', horizon: null, note: 'Zz-Notiztest' }] }));
    }
  });
  await page.goto('/profil');
  const entry = page.locator('section', { has: page.locator('#pc-goals-body') }).locator('.profile-entry').first();
  await entry.locator('.goal-ai summary').click();
  const prompt = entry.getByLabel('Prompt für deine KI');
  await expect(prompt).toHaveValue(/Ziel: "Praktikum finden"/);
  await expect(prompt).toHaveValue(/Bereich: "Consulting"/);
  await expect(prompt).not.toHaveValue(/Zz-Fachtest|Zz-Skilltest|Zz-Notiztest/);
  // Profil mitgeben: nur auf Wunsch, nie die Notiz
  await entry.getByLabel(/Mein Profil mitgeben/).check();
  await expect(prompt).toHaveValue(/Zz-Fachtest/);
  await expect(prompt).toHaveValue(/Zz-Skilltest/);
  await expect(prompt).not.toHaveValue(/Zz-Notiztest/);
  // kaputte Antwort
  const answer = entry.getByLabel('Antwort deiner KI einfügen');
  await answer.fill('Das kann ich leider nicht.');
  await entry.getByRole('button', { name: 'Antwort auswerten' }).click();
  await expect(entry.getByRole('status').filter({ hasText: 'kein lesbares JSON' })).toBeVisible();
  // gute Antwort mit Fremdem: nur Schritte, Kontaktdaten raus, done wird ignoriert
  await answer.fill('Gern:\n{"steps":[{"text":"Drei Fallstudien üben","done":true},{"text":"Schreibe an chef@example.org"},"Lebenslauf zuschneiden",{"text":"Zwei Beratungen anschreiben"}],"andere":[{"text":"Fremd"}]}');
  await entry.getByRole('button', { name: 'Antwort auswerten' }).click();
  const boxes = entry.locator('.goal-ai .cv-suggest input[type=checkbox]');
  await expect(boxes).toHaveCount(3);
  await expect(entry.locator('.goal-ai .cv-suggest')).not.toContainText('example.org');
  await expect(entry.locator('.goal-ai .cv-suggest')).not.toContainText('Fremd');
  await boxes.nth(1).uncheck(); // "Lebenslauf zuschneiden" abwählen
  await entry.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(entry.locator('.goal-step-list li')).toHaveText([/Drei Fallstudien üben/, /Zwei Beratungen anschreiben/]);
  await expect(entry.locator('.goal-step-list input:checked')).toHaveCount(0); // done aus der Antwort zählt nie
  await expect(entry.locator('.goal-stand-name')).toHaveText('Deckblatt-Autor');
  // nichts davon geht an den Server
  expect(requests.filter((r) => /^(POST|PUT|PATCH|DELETE)/.test(r) && !r.includes('/api/stats/view'))).toEqual([]);
  expect(requests.filter((r) => /Zz-Fachtest|Zz-Skilltest|Zz-Notiztest|Fallstudien/.test(r))).toEqual([]);
  await expectNoPageOverflow(page);
  expectClean(seen);
});

test('Für dich: Hinweis zum Hauptziel mit nächstem Schritt, Schritte festlegen, Ziel setzen (Stufe B, AC-3, AC-16)', async ({ page }) => {
  const seen = watchPage(page);
  const profile = (goals) => ({ version: 2, categories: ['Networking'], goals });
  const g = (kind, steps) => ({ kind, field: 'Consulting', horizon: null, note: '', ...(steps ? { steps } : {}) });
  const set = (p) => page.addInitScript((v) => localStorage.setItem('studenthub.profile', JSON.stringify(v)), p);
  // Hauptziel (erstes Ziel) mit Schritten: Stufe und nächster offener Schritt
  await set(profile([g('Gründen', [{ text: 'Idee aufschreiben', done: true }, { text: 'Mit drei Nutzern sprechen', done: false }, { text: 'Ein Start-up-Event besuchen', done: false }]), g('Praktikum finden')]));
  await page.goto('/fuer-dich');
  const hint = page.locator('.goal-hint');
  await expect(hint).toContainText('Dein Ziel: Gründen');
  await expect(hint).toContainText('Folienschmied');
  await expect(hint.getByRole('link')).toHaveText('Nächster Schritt: Mit drei Nutzern sprechen ›');
  await hint.getByRole('link').click();
  await expect(page).toHaveURL(/\/profil$/);
  expectClean(seen);
});

test('Für dich: Ziel ohne Schritte und Profil ohne Ziel', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('studenthub.profile')) localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, categories: ['Networking'], goals: [{ kind: 'Praktikum finden', field: 'Consulting', horizon: null, note: '' }] }));
  });
  await page.goto('/fuer-dich');
  await expect(page.locator('.goal-hint')).toContainText('Dein Ziel: Praktikum finden');
  await expect(page.locator('.goal-hint').getByRole('link', { name: /Schritte festlegen/ })).toBeVisible();
  await page.evaluate(() => localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, categories: ['Networking'] })));
  await page.reload();
  await expect(page.locator('.goal-hint').getByRole('link', { name: /Ziel setzen/ })).toBeVisible();
  await expectNoPageOverflow(page);
});

test('Für dich: alle Schritte erledigt', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('studenthub.profile', JSON.stringify({ version: 2, categories: ['Networking'], goals: [{ kind: 'Sonstiges', field: '', horizon: null, note: '', steps: [{ text: 'a', done: true }, { text: 'b', done: true }, { text: 'c', done: true }] }] })));
  await page.goto('/fuer-dich');
  await expect(page.locator('.goal-hint')).toContainText('Dirigent der Decks');
  await expect(page.locator('.goal-hint')).toContainText('Alle Schritte erledigt');
});
