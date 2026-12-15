// Profil-Abgleich mit dem Konto (lib/profile/sync.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, emptyProfile, loadProfile, saveProfile } from '../src/lib/matching/profile.js';
import { META_KEY, deleteRemoteProfile, pullProfile, pushProfile } from '../src/lib/profile/sync.js';

const memory = (initial = {}) => {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => (data[k] = String(v)), removeItem: (k) => delete data[k] };
};

// Falscher Server: ein Profil pro Konto
function fakeApi(initial = null, { failPut = false } = {}) {
  const calls = [];
  const server = { data: initial, updatedAt: initial ? 1000 : null };
  return {
    server,
    calls,
    auth: {
      getData: async () => ({ data: server.data, updatedAt: server.updatedAt }),
      putData: async (kind, data) => {
        calls.push(['put', kind]);
        if (failPut) throw Object.assign(new Error('offline'), { status: 500 });
        server.data = data;
        server.updatedAt += 1;
        return { ok: true, updatedAt: server.updatedAt };
      },
      removeData: async () => {
        calls.push(['remove']);
        server.data = null;
        server.updatedAt = null;
      },
    },
  };
}

const profile = (over = {}) => ({ ...emptyProfile(), categories: ['Consulting'], ...over });
const stored = (storage, p, today) => saveProfile(storage, p, { today });

test('neues Gerät: Profil aus dem Konto wird übernommen', async () => {
  const api = fakeApi(profile({ cities: { primary: 'Wien', secondary: '' }, updatedAt: '2026-12-01' }));
  const storage = memory();
  const res = await pullProfile({ api, storage });
  assert.equal(res.changed, true);
  assert.equal(loadProfile(storage).cities.primary, 'Wien');
  assert.equal(loadProfile(storage).updatedAt, '2026-12-01');
  assert.equal(JSON.parse(storage.data[META_KEY]).serverAt, 1000);
  assert.deepEqual(api.calls, []);
});

test('lokales Profil, Konto leer: wird hochgeladen', async () => {
  const api = fakeApi();
  const storage = memory();
  stored(storage, profile(), '2026-12-10');
  const res = await pullProfile({ api, storage });
  assert.equal(res.changed, false);
  assert.deepEqual(api.calls, [['put', 'profile']]);
  assert.equal(api.server.data.categories[0], 'Consulting');
});

test('Konto wurde auf anderem Gerät geändert: Stand aus dem Konto gewinnt', async () => {
  const api = fakeApi(profile({ updatedAt: '2026-12-01' }));
  const storage = memory();
  await pullProfile({ api, storage });
  api.server.data = profile({ categories: ['Hackathon'], updatedAt: '2026-12-12' });
  api.server.updatedAt = 5000;
  const res = await pullProfile({ api, storage });
  assert.equal(res.changed, true);
  assert.deepEqual(loadProfile(storage).categories, ['Hackathon']);
});

test('nichts geändert: kein Schreibvorgang', async () => {
  const api = fakeApi(profile({ updatedAt: '2026-12-01' }));
  const storage = memory();
  await pullProfile({ api, storage });
  const res = await pullProfile({ api, storage });
  assert.deepEqual(res, { ok: true, changed: false });
  assert.deepEqual(api.calls, []);
});

test('fehlgeschlagenes Hochladen bleibt vorgemerkt und geht beim nächsten Abgleich vor', async () => {
  const storage = memory();
  stored(storage, profile({ categories: ['Legal'] }), '2026-12-10');
  const failing = fakeApi(profile({ updatedAt: '2026-12-01' }), { failPut: true });
  assert.equal((await pushProfile({ api: failing, storage })).ok, false);
  assert.equal(JSON.parse(storage.data[META_KEY]).pending, true);

  const ok = fakeApi(profile({ categories: ['Hackathon'], updatedAt: '2026-12-01' }));
  const res = await pullProfile({ api: ok, storage });
  assert.equal(res.changed, false);
  assert.deepEqual(ok.server.data.categories, ['Legal']);
  assert.equal(JSON.parse(storage.data[META_KEY]).pending, false);
});

test('erster Abgleich mit Profil auf beiden Seiten: das jüngere gewinnt', async () => {
  const older = fakeApi(profile({ categories: ['Hackathon'], updatedAt: '2026-12-01' }));
  const s1 = memory();
  stored(s1, profile({ categories: ['Legal'] }), '2026-12-10');
  assert.equal((await pullProfile({ api: older, storage: s1 })).changed, false);
  assert.deepEqual(older.server.data.categories, ['Legal']);

  const newer = fakeApi(profile({ categories: ['Hackathon'], updatedAt: '2026-12-14' }));
  const s2 = memory();
  stored(s2, profile({ categories: ['Legal'] }), '2026-12-10');
  assert.equal((await pullProfile({ api: newer, storage: s2 })).changed, true);
  assert.deepEqual(loadProfile(s2).categories, ['Hackathon']);
});

test('leeres lokales Profil wird nie hochgeladen', async () => {
  const api = fakeApi();
  const res = await pushProfile({ api, storage: memory() });
  assert.equal(res.skipped, true);
  assert.deepEqual(api.calls, []);
});

test('Profil löschen entfernt auch die Kopie im Konto', async () => {
  const api = fakeApi(profile());
  const storage = memory({ [STORAGE_KEY]: '{}', [META_KEY]: '{"serverAt":1}' });
  assert.equal((await deleteRemoteProfile({ api, storage })).ok, true);
  assert.equal(api.server.data, null);
  assert.equal(META_KEY in storage.data, false);
});

test('Konto nicht erreichbar: lokales Profil bleibt unberührt', async () => {
  const api = { auth: { getData: async () => { throw Object.assign(new Error('x'), { status: 500 }); } } };
  const storage = memory();
  stored(storage, profile(), '2026-12-10');
  assert.equal((await pullProfile({ api, storage })).ok, false);
  assert.deepEqual(loadProfile(storage).categories, ['Consulting']);
});

// ---- Merkliste ----
import { pullSaved, pushSaved, SAVED_META_KEY } from '../src/lib/savedSync.js';
import { SAVED_KEY, serializeSaved } from '../src/lib/saved.js';

const ev = (id) => ({ id, title: `Event ${id}`, start_date: '2027-03-01', end_date: null, location: 'Wien', url: null, source: null, category: 'Consulting', savedAt: '2026-12-01' });
const savedApi = (items) => {
  const api = fakeApi();
  api.server.data = items ? JSON.parse(serializeSaved(items)) : null;
  api.server.updatedAt = items ? 1000 : null;
  return api;
};
const TODAY = '2026-12-15';

test('Merkliste: neues Gerät übernimmt die Liste aus dem Konto', async () => {
  const api = savedApi([ev(1), ev(2)]);
  const res = await pullSaved({ api, storage: memory(), today: TODAY });
  assert.equal(res.changed, true);
  assert.deepEqual(res.items.map((i) => i.id).sort(), [1, 2]);
});

test('Merkliste: erster Abgleich mit Einträgen auf beiden Seiten vereinigt und sichert zurück', async () => {
  const api = savedApi([ev(1)]);
  const storage = memory({ [SAVED_KEY]: serializeSaved([ev(2)]) });
  const res = await pullSaved({ api, storage, today: TODAY });
  assert.deepEqual(res.items.map((i) => i.id).sort(), [1, 2]);
  assert.equal(api.server.data.items.length, 2);
});

test('Merkliste: später entfernter Eintrag kommt nicht zurück', async () => {
  const api = savedApi([ev(1), ev(2)]);
  const storage = memory();
  await pullSaved({ api, storage, today: TODAY });
  storage.setItem(SAVED_KEY, serializeSaved([ev(1)]));
  assert.equal((await pushSaved({ api, storage, today: TODAY })).ok, true);
  const res = await pullSaved({ api, storage, today: TODAY });
  assert.equal(res.changed, false);
  assert.equal(api.server.data.items.length, 1);
  assert.equal(JSON.parse(storage.data[SAVED_META_KEY]).pending, false);
});

test('Merkliste: leeres Konto und leere Liste schreiben nichts', async () => {
  const api = savedApi(null);
  const res = await pullSaved({ api, storage: memory(), today: TODAY });
  assert.equal(res.changed, false);
  assert.deepEqual(api.calls, []);
});
