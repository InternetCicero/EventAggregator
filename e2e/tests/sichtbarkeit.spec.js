// Sichtbarkeit, öffentliches Profil, "Wer ist dabei" (Vision Stufe E). Schnittstellen nachgebildet;
// die echte Logik prüft server/test/social.test.js.
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const today = new Date();
const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const EVENT = { id: 4712, title: 'Sicht-Event heute', description: '', category: 'Networking', format: 'onsite', location: 'Berlin', start_date: `${iso}T18:00`, end_date: null, tags: [], source: 'manual' };

async function mock(page, { asked = null } = {}) {
  const st = { vis: { askedAt: asked, showProfile: false, showAttendance: false, showLeaderboard: false, hasProfile: false, profile: null }, askedCalls: 0, saved: null, reports: [], confirmed: [] };
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
  await page.route('**/api/events?*', (r) => json(r, [EVENT]));
  await page.route('**/api/events', (r) => json(r, [EVENT]));
  await page.route('**/api/auth/me', (r) => json(r, { email: 'a@example.com', origin: 'Test', createdAt: 1, lastLoginAt: 2 }));
  // Profil und Merkliste im Konto (lib/profile/sync.js): leeres Konto, Speichern wird bestätigt
  await page.route('**/api/me/data/*', (r) => (r.request().method() === 'PUT' ? json(r, { ok: true, updatedAt: 1 }) : json(r, { data: null, updatedAt: null })));
  await page.route('**/api/me/stats', (r) => json(r, { attended: 1, going: 0, xp: 10, level: 1, from: 0, to: 25, intoLevel: 10, span: 25, byCategory: [], byMonth: [] }));
  await page.route('**/api/me/attendance', (r) => json(r, { items: [{ eventId: EVENT.id, status: 'attended', proof: null, title: EVENT.title, start: EVENT.start_date, category: 'Networking' }] }));
  await page.route('**/api/me/blocks', (r) => json(r, { items: [] }));
  await page.route('**/api/me/visibility', async (r) => {
    const req = r.request();
    if (req.method() === 'PUT') {
      st.vis = { ...st.vis, ...JSON.parse(req.postData()) };
      return json(r, st.vis);
    }
    return json(r, st.vis);
  });
  await page.route('**/api/me/linkedin', (r) => {
    const url = JSON.parse(r.request().postData()).url;
    st.vis.linkedinUrl = url ? url.replace('de.', 'www.') : null;
    if (!url) st.vis.linkedinVisible = false;
    return json(r, { linkedinUrl: st.vis.linkedinUrl });
  });
  await page.route('**/api/me/discoverable', (r) => {
    st.vis.discoverable = JSON.parse(r.request().postData()).on === true;
    return json(r, { discoverable: st.vis.discoverable });
  });
  await page.route('**/api/me/reachable', (r) => {
    st.vis.reachable = JSON.parse(r.request().postData()).on === true;
    return json(r, { reachable: st.vis.reachable });
  });
  await page.route('**/api/me/visibility/asked', (r) => {
    st.askedCalls += 1;
    st.vis.askedAt = 1;
    return json(r, st.vis);
  });
  await page.route('**/api/me/public-profile', async (r) => {
    st.saved = JSON.parse(r.request().postData());
    st.vis.hasProfile = true;
    st.vis.profile = { publicId: 'abcdef123456', ...st.saved, goalKinds: st.saved.goalKinds || [] };
    return json(r, { profile: st.vis.profile, visibility: st.vis });
  });
  await page.route('**/api/me/events/*/attendees', (r) => json(r, { members: [{ publicId: 'zzzzzzzzzzzz', displayName: 'Mara', status: 'attended', confirmedByMe: false, canConfirm: true }], count: null, mine: 'attended' }));
  await page.route('**/api/me/events/*/attendees/*/confirm', (r) => {
    st.confirmed.push(r.request().url());
    return json(r, { ok: true, awarded: 2, targetAwarded: 10 });
  });
  await page.route('**/api/me/profiles/zzzzzzzzzzzz', (r) => json(r, { publicId: 'zzzzzzzzzzzz', displayName: 'Mara', bio: 'Neugierig', styleType: 'netzwerker', studySubject: 'BWL', city: 'Berlin', goalKinds: ['Praktikum finden'], level: 2, attended: 3, self: false }));
  await page.route('**/api/me/reports', (r) => {
    st.reports.push(JSON.parse(r.request().postData()));
    return json(r, { ok: true });
  });
  return st;
}

test('erste Anmeldung: Frage nach Sichtbarkeit, "Privat lassen" merkt sich die Antwort', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/');
  const prompt = page.getByRole('region', { name: 'Sichtbarkeit' });
  await expect(prompt).toBeVisible();
  await prompt.getByRole('button', { name: 'Privat lassen' }).click();
  await expect(prompt).toHaveCount(0);
  expect(st.askedCalls).toBe(1);
  expectClean(problems);
});

test('Profil anlegen, freigeben, Seite ohne Überlauf', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page, { asked: 1 });
  await page.goto('/sichtbarkeit');
  await expect(page.getByRole('checkbox', { name: /Mein Profil ist/ })).toBeDisabled();
  await page.getByLabel(/Anzeigename/).fill('Lena K');
  await page.getByLabel(/Kurztext/).fill('Suche ein Praktikum im Marketing');
  await page.getByRole('button', { name: 'Profil speichern' }).click();
  await expect(page.getByText('Profil gespeichert.')).toBeVisible();
  expect(st.saved.displayName).toBe('Lena K');
  await page.getByRole('checkbox', { name: /Mein Profil ist/ }).click();
  await expect(page.getByRole('checkbox', { name: /Mein Profil ist/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /Wer ist dabei/ })).toBeEnabled();
  expect(st.vis.showProfile).toBe(true);
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Rangliste nicht/nur Kontakte/alle und LinkedIn-Link nur für Verbundene (Stufe J2)', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page, { asked: 1 });
  st.vis = { ...st.vis, hasProfile: true, profile: { publicId: 'abcdef123456', displayName: 'Lena K', bio: '', studySubject: '', city: '', goalKinds: [], styleType: null } };
  await page.goto('/sichtbarkeit');
  await page.getByRole('checkbox', { name: /Mein Profil ist/ }).click();
  // Beim ersten Veröffentlichen ist „nur Kontakte“ vorgeschlagen
  await expect(page.getByRole('radio', { name: /Nur meine Kontakte/ })).toBeChecked();
  expect(st.vis.showLeaderboardContacts).toBe(true);
  expect(st.vis.showLeaderboard).toBe(false);
  await page.getByRole('radio', { name: /Alle Mitglieder/ }).click();
  await expect.poll(() => st.vis.showLeaderboard).toBe(true);
  await page.getByRole('radio', { name: /Ich erscheine nicht/ }).click();
  await expect.poll(() => [st.vis.showLeaderboard, st.vis.showLeaderboardContacts]).toEqual([false, false]);
  const link = page.getByRole('checkbox', { name: /Nur Verbundene sehen den Link/ });
  await expect(link).toBeDisabled();
  await page.getByLabel(/Dein LinkedIn-Profil/).fill('https://de.linkedin.com/in/lena-k');
  await page.getByRole('button', { name: 'LinkedIn speichern' }).click();
  await expect(page.getByText('LinkedIn-Adresse gespeichert.')).toBeVisible();
  await expect(link).toBeEnabled();
  await link.click();
  await expect.poll(() => st.vis.linkedinVisible).toBe(true);
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Sichtbarkeit: „auffindbar“ für Kontaktlisten ist standardmäßig aus und lässt sich einschalten', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page, { asked: 1 });
  st.vis = { ...st.vis, showProfile: true, hasProfile: true, profile: { publicId: 'abcdef123456', displayName: 'Lena K', bio: '', studySubject: '', city: '', goalKinds: [], styleType: null } };
  await page.goto('/sichtbarkeit');
  const box = page.getByRole('checkbox', { name: /über ihre importierte Kontaktliste finden/ });
  await expect(box).toBeVisible();
  await expect(box).not.toBeChecked();
  await box.click();
  await expect.poll(() => st.vis.discoverable).toBe(true);
  await expect(page.getByText('Du bist jetzt über Kontaktlisten auffindbar.')).toBeVisible();
  await expect(box).toBeChecked();
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Sichtbarkeit: „über gemeinsame Kontakte erreichbar“ ist standardmäßig aus', async ({ page }) => {
  const st = await mock(page, { asked: 1 });
  st.vis = { ...st.vis, showProfile: true, hasProfile: true, profile: { publicId: 'abcdef123456', displayName: 'Lena K', bio: '', studySubject: '', city: '', goalKinds: [], styleType: null } };
  await page.goto('/sichtbarkeit');
  const box = page.getByRole('checkbox', { name: /Über gemeinsame Kontakte erreichbar/ });
  await expect(box).not.toBeChecked();
  await box.click();
  await expect.poll(() => st.vis.reachable).toBe(true);
  await expect(box).toBeChecked();
});

test('Wer ist dabei: Mitglied bestätigen, Profil ansehen und melden', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page, { asked: 1 });
  await page.goto('/');
  const card = page.locator('.event-card', { hasText: EVENT.title });
  await card.getByRole('button', { name: 'Wer ist dabei?' }).click();
  await card.getByRole('button', { name: 'Teilnahme bestätigen' }).click();
  await expect(card.getByText('Bestätigt · +2 XP')).toBeVisible();
  expect(st.confirmed).toHaveLength(1);
  await page.goto('/netzwerk/profil/zzzzzzzzzzzz');
  await expect(page.getByRole('heading', { name: 'Mara' })).toBeVisible();
  await expect(page.getByText('Netzwerker')).toBeVisible();
  await page.getByRole('button', { name: 'Melden' }).click();
  await page.getByRole('button', { name: 'Spam oder Werbung' }).click();
  await expect(page.getByText('Danke, die Meldung ist angekommen.')).toBeVisible();
  expect(st.reports[0]).toEqual({ kind: 'profile', id: 'zzzzzzzzzzzz', reason: 'spam' });
  await expectNoPageOverflow(page);
  expectClean(problems);
});
