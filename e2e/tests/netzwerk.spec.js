// Vernetzen und Rangliste (Vision Stufe F). Schnittstellen nachgebildet; echte Logik: server/test/connections.test.js.
const { test, expect } = require('@playwright/test');
const { watchPage, expectClean, expectNoPageOverflow } = require('./helpers');

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const INTRO = [{ id: 7, reason: 'projekt', note: 'Ihr sucht beide Leute fürs Hackathon-Team.', introducer: { publicId: 'aaaaaaaaaaaa', displayName: 'Ben' }, other: { publicId: 'gggggggggggg', displayName: 'Gero', level: 3 }, createdAt: Date.now() }];

async function mock(page, { loggedIn = true } = {}) {
  const st = { calls: [], data: { connected: [{ publicId: 'aaaaaaaaaaaa', displayName: 'Ben', level: 2, note: 'Beim Kaffee' }], incoming: [{ publicId: 'bbbbbbbbbbbb', displayName: 'Cara', level: 1 }], outgoing: [] }, conn: 'none', boards: [], attendance: [], suggestions: [{ publicId: 'ffffffffffff', displayName: 'Finn', level: 1, events: 2, projects: 1 }] };
  await page.route('**/api/health', (r) => json(r, { ok: true, accounts: true }));
  await page.route('**/api/auth/me', (r) => (loggedIn ? json(r, { email: 'a@example.com', origin: 'Test', createdAt: 1, lastLoginAt: 2, network: { incoming: st.data.incoming.length } }) : json(r, { error: 'x' }, 401)));
  // Profil und Merkliste im Konto (lib/profile/sync.js): leeres Konto, Speichern wird bestätigt
  await page.route('**/api/me/data/*', (r) => (r.request().method() === 'PUT' ? json(r, { ok: true, updatedAt: 1 }) : json(r, { data: null, updatedAt: null })));
  await page.route('**/api/me/visibility', (r) => json(r, { askedAt: 1, showProfile: true, showAttendance: false, showLeaderboard: true, hasProfile: true, profile: null }));
  await page.route('**/api/me/attendance', (r) => json(r, { items: st.attendance }));
  await page.route('**/api/me/stats', (r) => json(r, { attended: 0, going: 0, xp: 0, level: 1, from: 0, to: 25, intoLevel: 0, span: 25, byCategory: [], byMonth: [] }));
  await page.route('**/api/me/suggestions', (r) => json(r, { items: st.suggestions }));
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
  // Einladungen auf die Plattform (Stufe J8); echte Logik: server/test/member-invites.test.js
  st.platform = { level: 3, quota: 5, items: [] };
  const platformView = () => {
    const used = st.platform.items.filter((i) => i.state !== 'zurueckgezogen').length;
    return { quota: st.platform.quota, used, left: st.platform.quota - used, minLevel: 2, level: st.platform.level, eligible: st.platform.level >= 2, items: st.platform.items };
  };
  await page.route('**/api/me/member-invites', (r) => {
    if (r.request().method() === 'POST') {
      st.calls.push('member-invite');
      st.platform.items.unshift({ id: st.platform.items.length + 1, state: 'offen', code: 'ABCD-EFGH-JKLM', createdAt: 1 });
      return json(r, { id: st.platform.items.length, code: 'ABCD-EFGH-JKLM' }, 201);
    }
    return json(r, platformView());
  });
  await page.route(/\/api\/me\/member-invites\/\d+$/, (r) => {
    st.calls.push('member-invite-revoke');
    st.platform.items = st.platform.items.map((i) => ({ ...i, state: 'zurueckgezogen' }));
    return json(r, platformView());
  });
  // Einladungscodes (Spec 2026-12-15-netzwerk-zielbild); echte Logik: server/test/invites.test.js
  st.invites = [];
  st.notes = [];
  await page.route('**/api/me/invites', (r) => {
    if (r.request().method() === 'POST') {
      const body = r.request().postDataJSON();
      const item = { id: st.invites.length + 1, token: 'abcdefghijklmnopqrstuv', mode: body.mode, note: body.note, expiresAt: body.mode === 'profile' ? null : Date.now() + 86_400_000, maxUses: body.mode === 'event' ? 200 : body.mode === 'profile' ? 1_000_000 : 1, uses: 0, active: true };
      st.invites.push(item);
      st.calls.push(`invite:${body.mode}:${body.note}`);
      return json(r, item, 201);
    }
    return json(r, { items: st.invites, maxActive: 3 });
  });
  await page.route(/\/api\/me\/invites\/\d+$/, (r) => {
    st.invites = [];
    return json(r, { ended: true });
  });
  await page.route('**/api/me/invites/abcdefghijklmnopqrstuv', (r) => json(r, { inviter: { publicId: 'eeeeeeeeeeee', displayName: 'Emma' }, note: 'Karrieremesse TU, 15.12.', mode: 'event', expiresAt: Date.now() + 3_600_000, connection: 'none' }));
  await page.route('**/api/me/invites/abcdefghijklmnopqrstuv/redeem', (r) => {
    st.calls.push(`redeem:${r.request().postDataJSON().note}`);
    return json(r, { status: 'connected', awarded: 5, inviter: { publicId: 'eeeeeeeeeeee', displayName: 'Emma' } });
  });
  await page.route('**/api/me/connections/*/note', (r) => {
    st.notes.push(r.request().postDataJSON?.() ?? null);
    st.calls.push(`note:${JSON.parse(r.request().postData()).note}`);
    return json(r, { note: JSON.parse(r.request().postData()).note });
  });
  // Kontakte importieren (Stufe J3); echte Logik: server/test/contact-match.test.js
  st.matchBodies = [];
  await page.route('**/api/me/import/match', (r) => {
    st.matchBodies.push(r.request().postDataJSON());
    return json(r, { items: [{ publicId: 'iiiiiiiiiiii', displayName: 'Ida', level: 2 }] });
  });
  // Warme Wege (Spec 7d); echte Logik: server/test/warm-paths.test.js
  st.paths = [];
  st.requests = [];
  await page.route('**/api/me/profiles/dddddddddddd/paths', (r) => json(r, { items: st.paths }));
  await page.route('**/api/me/introduction-requests', (r) => {
    if (r.request().method() === 'POST') {
      const b = r.request().postDataJSON();
      st.calls.push(`ask:${b.introducer}>${b.target}:${b.reason}:${b.note}`);
      return json(r, { status: 'pending' }, 201);
    }
    return json(r, { items: st.requests });
  });
  await page.route('**/api/me/introduction-requests/*/accept', (r) => {
    st.calls.push('request-accept');
    st.requests = [];
    return json(r, { status: 'accepted' });
  });
  await page.route('**/api/me/introduction-requests/*/decline', (r) => {
    st.calls.push('request-decline');
    st.requests = [];
    return json(r, { status: 'declined' });
  });
  // Vorstellungen (Spec 7c); echte Logik: server/test/introductions.test.js
  st.intros = [];
  await page.route('**/api/me/introductions', (r) => {
    if (r.request().method() === 'POST') {
      const b = r.request().postDataJSON();
      st.calls.push(`introduce:${b.a}>${b.b}:${b.reason}:${b.note}`);
      return json(r, { status: 'pending' }, 201);
    }
    return json(r, { items: st.intros });
  });
  await page.route('**/api/me/introductions/*/accept', (r) => {
    st.calls.push('intro-accept');
    st.intros = [];
    return json(r, { status: 'connected', awarded: 5, introducerAwarded: 2 });
  });
  await page.route('**/api/me/introductions/*/decline', (r) => {
    st.calls.push('intro-decline');
    st.intros = [];
    return json(r, { status: 'declined' });
  });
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
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('img', { name: /1 offene Anfrage/ })).toBeVisible();
  await page.getByRole('button', { name: 'Annehmen' }).click();
  await expect(page.getByText('Vernetzt · +5 XP')).toBeVisible();
  expect(st.calls).toContain('accept');
  await expectNoPageOverflow(page);
  await expect(page.getByRole('navigation', { name: 'Netzwerk' }).getByRole('link', { name: 'Rangliste' })).toHaveCount(0);
  await page.getByRole('group', { name: 'Ansicht' }).getByRole('link', { name: 'Rangliste' }).click();
  await expect(page.getByText('Dein Rang: 2 (15 XP)')).toBeVisible();
  await expect.poll(() => st.boards.at(-1)).toBe('?scope=kontakte&period=woche');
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

test('Kontakte: „+ Kontakt“ erzeugt einen Event-Code mit QR, Link und Notiz; Beenden entfernt ihn', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk');
  await page.getByRole('button', { name: '+ Kontakt' }).click();
  await page.getByRole('button', { name: 'Event (24 Stunden)' }).click();
  await page.getByLabel('Notiz für alle, die du hier triffst').fill('Karrieremesse TU, 15.12.');
  await page.getByRole('button', { name: 'Code erzeugen' }).click();
  await expect(page.getByRole('img', { name: 'QR-Code für dein Event' })).toBeVisible();
  await expect(page.getByText('0 von 200 genutzt')).toBeVisible();
  expect(st.calls).toContain('invite:event:Karrieremesse TU, 15.12.');
  await expectNoPageOverflow(page);
  await page.getByRole('button', { name: /Code beenden/ }).click();
  await expect(page.getByText('Noch kein aktiver Code.')).toBeVisible();
  expectClean(problems);
});

test('Kontakte: Notiz je Kontakt ändern', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk');
  await expect(page.getByText('„Beim Kaffee“')).toBeVisible();
  await page.getByRole('button', { name: 'Notiz zu Ben ändern' }).click();
  await page.getByRole('textbox', { name: 'Notiz zu Ben' }).fill('Hackathon-Team');
  await page.getByRole('button', { name: 'Speichern' }).click();
  expect(st.calls).toContain('note:Hackathon-Team');
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Einladung: Code öffnen, Herkunftsnotiz sehen, mit einem Tipp vernetzen', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk/einladung/abcdefghijklmnopqrstuv');
  await expect(page.getByText('Emma möchte sich mit dir vernetzen.')).toBeVisible();
  await expect(page.getByLabel(/Deine Notiz zu Emma/)).toHaveValue('Karrieremesse TU, 15.12.');
  await expectNoPageOverflow(page);
  await page.getByRole('button', { name: 'Vernetzen' }).click();
  await expect(page.getByText(/Ihr seid vernetzt · \+5 XP/)).toBeVisible();
  expect(st.calls).toContain('redeem:Karrieremesse TU, 15.12.');
  expectClean(problems);
});

test('Einladung ohne Konto: Hinweis zur Anmeldung, keine Anfragen an /api/me', async ({ page }) => {
  const calls = [];
  page.on('request', (r) => r.url().includes('/api/me/') && calls.push(r.url()));
  await mock(page, { loggedIn: false });
  await page.goto('/netzwerk/einladung/abcdefghijklmnopqrstuv');
  await expect(page.getByText(/Zugangscode/)).toBeVisible();
  expect(calls).toEqual([]);
});

test('Kontakte: Vorschläge mit Begründung, ein Tipp zum Vernetzen', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk');
  await page.getByRole('button', { name: 'Vorschläge (1)' }).click();
  await expect(page.getByText('2 gemeinsame Events · 1 gemeinsames Projekt')).toBeVisible();
  await page.getByRole('button', { name: 'Vernetzen mit Finn' }).click();
  expect(st.calls).toContain('connect');
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('„+ Kontakt“: fester Code ohne Ablauf; Event-Notiz mit dem heutigen Event vorbelegt', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  const today = new Date();
  today.setHours(10, 0, 0, 0);
  st.attendance = [{ eventId: 5, status: 'going', title: 'Karrieremesse TU', start: today.toISOString().slice(0, 19), category: 'Networking' }];
  await page.goto('/netzwerk');
  await page.getByRole('button', { name: '+ Kontakt' }).click();
  await page.getByRole('button', { name: 'Event (24 Stunden)' }).click();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  await expect(page.getByLabel('Notiz für alle, die du hier triffst')).toHaveValue(`Karrieremesse TU, ${dd}.${mm}.`);
  await page.getByRole('button', { name: 'Fester Code' }).click();
  await page.getByRole('button', { name: 'Code erzeugen' }).click();
  await expect(page.getByRole('img', { name: 'QR-Code für dein Profil' })).toBeVisible();
  await expect(page.getByText('ohne Ablauf · 0× genutzt')).toBeVisible();
  expect(st.calls.some((c) => c.startsWith('invite:profile:'))).toBe(true);
  await expectNoPageOverflow(page);
  expectClean(problems);
});

test('Kontakte: Vorstellung erhalten, annehmen gibt XP', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  st.intros = INTRO;
  await page.goto('/netzwerk');
  await expect(page.getByRole('heading', { name: 'Vorstellungen (1)' })).toBeVisible();
  await expect(page.getByText('stellt dir')).toBeVisible();
  await expect(page.getByText('Ihr sucht beide Leute fürs Hackathon-Team.')).toBeVisible();
  await page.getByRole('button', { name: 'Vorstellung von Gero annehmen' }).click();
  await expect(page.getByText('Zugesagt · +5 XP')).toBeVisible();
  expect(st.calls).toContain('intro-accept');
  await expect(page.getByRole('heading', { name: 'Vorstellungen' })).toHaveCount(0);
  expectClean(problems);
});

test('Kontakte: Vorstellung ablehnen', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  st.intros = INTRO;
  await page.goto('/netzwerk');
  await page.getByRole('button', { name: 'Vorstellung von Gero ablehnen' }).click();
  expect(st.calls).toContain('intro-decline');
  expectClean(problems);
});

test('Kontakte: zwei Kontakte einander vorstellen (Grund und ein Satz)', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  st.data.connected.push({ publicId: 'hhhhhhhhhhhh', displayName: 'Hanna', level: 1, note: '' });
  await page.goto('/netzwerk');
  await page.getByRole('button', { name: 'Ben vorstellen', exact: true }).click();
  await page.getByLabel('Ben vorstellen an').selectOption('hhhhhhhhhhhh');
  await page.getByLabel('Grund der Vorstellung').selectOption('event');
  await page.getByLabel('Ein Satz zur Vorstellung').fill('Beide beim Gründerabend');
  await expectNoPageOverflow(page);
  await page.locator('.intro-form').getByRole('button', { name: 'Vorstellen', exact: true }).click();
  await expect(page.getByText('Vorstellung gesendet. Beide müssen zustimmen.')).toBeVisible();
  expect(st.calls).toContain('introduce:aaaaaaaaaaaa>hhhhhhhhhhhh:event:Beide beim Gründerabend');
  expectClean(problems);
});

test('Kontakte: „+ Kontakt“ steht bündig zur Segmentleiste', async ({ page }, testInfo) => {
  await mock(page);
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Hauptmenü' }).getByRole('link', { name: 'Netzwerk' }).click();
  const button = page.getByRole('button', { name: '+ Kontakt' });
  await expect(button).toBeVisible();
  const seg = await page.locator('.toolbar .segmented').first().boundingBox();
  const btn = await button.boundingBox();
  if (testInfo.project.name === 'desktop') {
    // gleiche Höhe und gleiche Ober-/Unterkante in einer Reihe
    expect(Math.abs(btn.y - seg.y)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(btn.height - seg.height)).toBeLessThanOrEqual(0.5);
  } else {
    // Mobil: eigene Zeile, volle Breite wie die Segmentleiste
    expect(Math.abs(btn.x - seg.x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(btn.width - seg.width)).toBeLessThanOrEqual(0.5);
  }
  await expectNoPageOverflow(page);
});

test('Kontakte importieren: LinkedIn-Datei lesen, nur Hashes senden, Treffer vernetzen', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk/import');
  await expect(page.getByRole('heading', { name: 'So geht’s mit LinkedIn' })).toBeVisible();
  const csv = 'Notes:\n"Manche E-Mail-Adressen fehlen."\n\nFirst Name,Last Name,URL,Email Address,Company,Position,Connected On\nIda,Muster,https://www.linkedin.com/in/ida-muster,,X,Y,01 Nov 2026\nJan,K,,jan@example.org,X,Y,01 Nov 2026\n';
  await page.locator('input[type=file]').setInputFiles({ name: 'Connections.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByText(/2 Kontakte aus CSV gelesen/)).toBeVisible();
  await expectNoPageOverflow(page);
  await page.getByRole('button', { name: 'Mit Mitgliedern abgleichen' }).click();
  await expect(page.getByRole('heading', { name: 'Gefunden (1)' })).toBeVisible();
  const sent = JSON.stringify(st.matchBodies);
  expect(sent).not.toContain('example.org');
  expect(sent).not.toContain('ida-muster');
  expect(st.matchBodies[0].hashes).toHaveLength(2);
  expect(st.matchBodies[0].hashes.every((h) => /^[0-9a-f]{64}$/.test(h.h))).toBe(true);
  await page.getByRole('button', { name: 'Vernetzen mit Ida' }).click();
  expect(st.calls).toContain('connect');
  await expect(page.getByText('Anfrage an Ida gesendet.')).toBeVisible();
  expectClean(problems);
});

test('Kontakte importieren: Datei ohne brauchbare Spalten gibt einen Hinweis', async ({ page }) => {
  const problems = watchPage(page);
  await mock(page);
  await page.goto('/netzwerk/import');
  await page.locator('input[type=file]').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') });
  await expect(page.getByText('Darin war nichts, womit ein Abgleich geht.')).toBeVisible();
  expectClean(problems);
});

test('Profil: gemeinsame Kontakte, vorstellen lassen als Hauptweg, direkt vernetzen bleibt', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  st.paths = [{ publicId: 'aaaaaaaaaaaa', displayName: 'Ben' }];
  await page.goto('/netzwerk/profil/dddddddddddd');
  await expect(page.getByText('Gemeinsame Kontakte:')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Direkt vernetzen' })).toBeVisible();
  await page.getByLabel('Grund der Bitte').selectOption('event');
  await page.getByLabel('Ein Satz zur Bitte').fill('Wir waren beide beim Gründerabend');
  await expectNoPageOverflow(page);
  await page.getByRole('button', { name: 'Vorstellen lassen' }).click();
  await expect(page.getByText('Bitte an Ben gesendet.')).toBeVisible();
  expect(st.calls).toContain('ask:aaaaaaaaaaaa>dddddddddddd:event:Wir waren beide beim Gründerabend');
  expectClean(problems);
});

test('Profil ohne gemeinsame Kontakte: nur „Vernetzen“', async ({ page }) => {
  const problems = watchPage(page);
  await mock(page);
  await page.goto('/netzwerk/profil/dddddddddddd');
  await expect(page.getByRole('button', { name: 'Vernetzen', exact: true })).toBeVisible();
  await expect(page.getByText('Gemeinsame Kontakte:')).toHaveCount(0);
  expectClean(problems);
});

test('Kontakte: Bitte um Vorstellung annehmen', async ({ page }) => {
  const problems = watchPage(page);
  const st = await mock(page);
  st.requests = [{ id: 3, reason: 'ziel', note: 'Gleiches Ziel', requester: { publicId: 'bbbbbbbbbbbb', displayName: 'Cara', level: 1 }, target: { publicId: 'dddddddddddd', displayName: 'Dora', level: 2 }, createdAt: Date.now() }];
  await page.goto('/netzwerk');
  await expect(page.getByRole('heading', { name: 'Bitten um Vorstellung (1)' })).toBeVisible();
  await expectNoPageOverflow(page);
  await page.getByRole('button', { name: 'Cara Dora vorstellen' }).click();
  await expect(page.getByText('Vorgestellt. Jetzt muss die andere Person zustimmen.')).toBeVisible();
  expect(st.calls).toContain('request-accept');
  expectClean(problems);
});

test('Einladen auf die Plattform: 5 insgesamt, Link mit Code, Zurückziehen gibt den Platz zurück', async ({ page }) => {
  const guard = watchPage(page);
  const st = await mock(page);
  await page.goto('/netzwerk');
  await page.getByRole('button', { name: '+ Kontakt' }).click();
  const box = page.getByRole('region', { name: 'Auf den Student Hub einladen' });
  await expect(box.getByRole('heading', { name: 'Auf den Student Hub einladen (5 von 5 übrig)' })).toBeVisible();
  await box.getByRole('button', { name: 'Einladung erzeugen' }).click();
  await expect(box.getByRole('heading', { name: /4 von 5 übrig/ })).toBeVisible();
  await expect(box.getByText('ABCD-EFGH-JKLM')).toBeVisible();
  await expect(box.getByRole('button', { name: 'Link kopieren' })).toBeVisible();
  await box.getByRole('button', { name: 'Zurückziehen' }).click();
  await expect(box.getByRole('heading', { name: /5 von 5 übrig/ })).toBeVisible();
  expect(st.calls).toEqual(expect.arrayContaining(['member-invite', 'member-invite-revoke']));
  await expectNoPageOverflow(page);
  expectClean(guard);
});

test('Einladen auf die Plattform: unter Level 2 nur ein Hinweis', async ({ page }) => {
  const st = await mock(page);
  st.platform.level = 1;
  await page.goto('/netzwerk');
  await page.getByRole('button', { name: '+ Kontakt' }).click();
  const box = page.getByRole('region', { name: 'Auf den Student Hub einladen' });
  await expect(box.getByText('Einladen kannst du ab Level 2. Du bist Level 1.')).toBeVisible();
  await expect(box.getByRole('button', { name: 'Einladung erzeugen' })).toHaveCount(0);
});
