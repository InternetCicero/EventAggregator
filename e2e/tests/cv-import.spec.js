// CV-Import auf /profil (Spec 2026-12-11-profil-v2, Abschnitt 6; AC-3, AC-5, AC-6, AC-10)
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const MARKER = 'Zzcvmarker7341';
const CV_TEXT = `Erika Beispiel
erika.beispiel@example.org
Ausbildung
10/2023 - heute  M.Sc. Wirtschaftsinformatik, Universität Leipzig
Berufserfahrung
06/2024 - 09/2024  Praktikantin Data Analytics, ${MARKER} GmbH
Kenntnisse
Python (sehr gut), SQL (gut)
Sprachen
Deutsch (Muttersprache), Englisch (C1)`;

const fixture = (name) => path.join(__dirname, '..', 'fixtures', name);
const isPdfAsset = (url) => /pdf\.min|pdf\.worker/.test(url);

async function openImport(page) {
  await page.goto('/profil');
  await page.getByRole('button', { name: 'CV einlesen' }).click();
}

test('Text einfügen: Vorschläge abwählen, übernehmen, erst Speichern legt etwas ab; kein CV-Inhalt im Netz oder Speicher', async ({ page }) => {
  const problems = watchPage(page);
  const sent = [];
  page.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  await openImport(page);
  await page.getByLabel(/Oder Text einfügen/).fill(CV_TEXT);
  await page.getByRole('button', { name: 'Text auswerten' }).click();

  const suggest = page.locator('.cv-suggest');
  await expect(suggest.getByText('Master, Wirtschaftsinformatik, Universität Leipzig, 2023–heute')).toBeVisible();
  await expect(suggest.getByText(/Praktikum, Praktikantin Data Analytics/)).toContainText(MARKER);
  await expect(suggest.getByText('Python (sehr gut)')).toBeVisible();
  await expect(suggest).not.toContainText('example.org');
  await expect(suggest).not.toContainText('Erika');

  await suggest.getByLabel('SQL (sicher)').uncheck();
  await suggest.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.locator('.cv-info')).toContainText('Einträge übernommen');

  // Im Formular, aber noch nicht gespeichert
  await expect(page.locator('.profile-section').filter({ hasText: 'Fähigkeiten' }).locator('input[type=text], input:not([type])').first()).toHaveValue('Python');
  expect(await page.evaluate(() => localStorage.getItem('studenthub.profile'))).toBeNull();

  await page.getByRole('button', { name: 'Profil speichern' }).click();
  const stored = await page.evaluate(() => localStorage.getItem('studenthub.profile'));
  const profile = JSON.parse(stored);
  expect(profile.skills.map((s) => s.name)).toContain('Python');
  expect(profile.skills.map((s) => s.name)).not.toContain('SQL');
  expect(profile.study[0].university).toBe('Universität Leipzig');
  expect(profile.cvImport.method).toBe('text');
  expect(stored).not.toContain('example.org');
  expect(stored).not.toContain('Erika');

  // AC-5: nichts vom CV an einen Server
  expect(sent.filter((s) => s.includes(MARKER) || s.includes('example.org') || s.includes('Erika'))).toEqual([]);
  expectClean(problems);
});

test('PDF: wird erst beim Einlesen geladen und liefert Vorschläge; Worker läuft unter der strengen CSP', async ({ page }) => {
  const problems = watchPage(page);
  const assets = [];
  page.on('request', (r) => isPdfAsset(r.url()) && assets.push(r.url()));
  await openImport(page);
  expect(assets, 'pdfjs darf vor dem Einlesen nicht geladen sein').toEqual([]);

  await page.getByLabel(/PDF auswählen/).setInputFiles(fixture('cv-beispiel.pdf'));
  const suggest = page.locator('.cv-suggest');
  await expect(suggest.getByText(/Master, Wirtschaftsinformatik, Universitaet Leipzig/)).toBeVisible({ timeout: 20000 });
  await expect(suggest.getByText('Python (sehr gut)')).toBeVisible();
  await expect(suggest.getByText(/Praktikum, Praktikantin Data Analytics, Beispiel Consulting GmbH/)).toBeVisible();
  await expect(suggest).not.toContainText('Beispielweg');
  await expect(suggest).not.toContainText('example.org');
  expect(assets.length).toBeGreaterThan(0);
  expect(assets.every((u) => u.startsWith('http://localhost') || u.startsWith('http://127.0.0.1'))).toBe(true);

  await suggest.getByRole('button', { name: 'Übernehmen' }).click();
  await page.getByRole('button', { name: 'Profil speichern' }).click();
  const profile = JSON.parse(await page.evaluate(() => localStorage.getItem('studenthub.profile')));
  expect(profile.cvImport.method).toBe('pdf');
  expectClean(problems);
});

test('Die Startseite lädt pdfjs nicht', async ({ page }) => {
  const assets = [];
  page.on('request', (r) => isPdfAsset(r.url()) && assets.push(r.url()));
  await page.goto('/profil');
  await page.waitForLoadState('networkidle');
  expect(assets).toEqual([]);
});

for (const [name, file, text] of [
  ['mehr als 10 Seiten', fixture('cv-elf-seiten.pdf'), /mehr als 10 Seiten/],
  ['PDF ohne Text (Scan)', fixture('cv-ohne-text.pdf'), /Kein Text gefunden/],
]) {
  test(`PDF-Grenze: ${name} wird mit Hinweis abgelehnt`, async ({ page }) => {
    await openImport(page);
    await page.getByLabel(/PDF auswählen/).setInputFiles(file);
    await expect(page.locator('.cv-info')).toContainText(text, { timeout: 20000 });
    await expect(page.locator('.cv-suggest')).toHaveCount(0);
  });
}

test('PDF-Grenze: über 5 MB und Dateien ohne PDF-Kennung werden abgelehnt', async ({ page }) => {
  await openImport(page);
  const input = page.getByLabel(/PDF auswählen/);
  await input.setInputFiles({ name: 'gross.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024 + 1)]) });
  await expect(page.locator('.cv-info')).toContainText('größer als 5 MB');
  await input.setInputFiles({ name: 'falsch.pdf', mimeType: 'application/pdf', buffer: Buffer.from('MZ nicht wirklich ein PDF') });
  await expect(page.locator('.cv-info')).toContainText('keine PDF-Datei');
});

test('Text ohne erkennbare Angaben und schon vorhandene Angaben bekommen einen Hinweis', async ({ page }) => {
  await openImport(page);
  await page.getByLabel(/Oder Text einfügen/).fill('Hallo Welt, ich mag Katzen.');
  await page.getByRole('button', { name: 'Text auswerten' }).click();
  await expect(page.locator('.cv-info')).toContainText('nichts Passendes erkannt');

  await page.getByLabel(/Oder Text einfügen/).fill('Sprachen\nEnglisch (C1)');
  await page.getByRole('button', { name: 'Text auswerten' }).click();
  await page.locator('.cv-suggest').getByRole('button', { name: 'Übernehmen' }).click();
  await page.getByRole('button', { name: 'CV einlesen' }).click();
  await page.getByLabel(/Oder Text einfügen/).fill('Sprachen\nEnglisch (C1)');
  await page.getByRole('button', { name: 'Text auswerten' }).click();
  await expect(page.locator('.cv-info')).toContainText('steht schon in deinem Profil');
});

test('Handy: Vorschläge laufen nicht über den Rand', async ({ page }) => {
  await openImport(page);
  await page.getByLabel(/Oder Text einfügen/).fill(CV_TEXT);
  await page.getByRole('button', { name: 'Text auswerten' }).click();
  await expect(page.locator('.cv-suggest')).toBeVisible();
  await expectNoPageOverflow(page);
});

const AI_ANSWER = `Klar, hier ist das JSON:
\`\`\`json
{"study":[{"degree":"Bachelor","subject":"Informatik","university":"Uni Beispiel","startYear":2022,"current":true}],
 "skills":[{"name":"${MARKER}Skill","level":2}],
 "goals":[{"kind":"Gründen"}],"__proto__":{"x":1}}
\`\`\``;

test('Eigene KI: Prompt ohne Kontaktdaten, Antwort einfügen, Vorschläge prüfen; nichts geht ins Netz', async ({ page }) => {
  const problems = watchPage(page);
  const sent = [];
  page.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  await openImport(page);
  await page.getByText('Mit deiner eigenen KI').click();
  await expect(page.getByLabel('Prompt für deine KI')).toHaveValue(/Name, E-Mail, Telefon, Adresse, Geburtsdatum/);
  await expect(page.getByText(/Dein CV geht dabei an den Anbieter deiner KI/)).toBeVisible();

  await page.getByLabel('Antwort deiner KI einfügen').fill(AI_ANSWER);
  await page.getByRole('button', { name: 'Antwort auswerten' }).click();
  const suggest = page.locator('.cv-suggest');
  await expect(suggest.getByText('Bachelor, Informatik, Uni Beispiel, 2022–heute')).toBeVisible();
  await expect(suggest.getByText(`${MARKER}Skill (sicher)`)).toBeVisible();
  await expect(suggest).not.toContainText('Gründen'); // Ziele werden nicht übernommen

  await suggest.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.locator('.cv-info')).toContainText('2 Einträge übernommen');
  expect(sent.filter((s) => s.includes(MARKER))).toEqual([]);
  const stored = await page.evaluate(() => localStorage.getItem('studenthub.profile'));
  expect(stored ?? '').not.toContain(MARKER); // erst Speichern legt etwas ab
  expectClean(problems);
});

test('Eigene KI: ungültige Antwort ergibt eine verständliche Meldung', async ({ page }) => {
  await openImport(page);
  await page.getByText('Mit deiner eigenen KI').click();
  await page.getByLabel('Antwort deiner KI einfügen').fill('Das ist leider kein JSON');
  await page.getByRole('button', { name: 'Antwort auswerten' }).click();
  await expect(page.locator('.cv-info')).toContainText('kein lesbares JSON');
  await page.getByLabel('Antwort deiner KI einfügen').fill('{"a":1}');
  await page.getByRole('button', { name: 'Antwort auswerten' }).click();
  await expect(page.locator('.cv-info')).toContainText('keine Angaben');
});

test('Beta-Hinweis: Einlesen läuft ohne KI und ist nicht optimal', async ({ page }) => {
  await page.goto('/profil');
  await expect(page.locator('.cv-import .beta-badge')).toHaveText('Beta');
  await page.getByRole('button', { name: 'CV einlesen' }).click();
  await expect(page.getByRole('note')).toContainText('ohne KI');
  await expect(page.getByRole('note')).toContainText('nicht bei jedem Layout');
});
