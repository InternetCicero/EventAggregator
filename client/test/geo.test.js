import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITIES } from '../src/lib/geo/cities.js';
import { CONSENT_KEY, hasStoredConsent, revokeConsent, storeConsent } from '../src/lib/geo/consent.js';
import { findCities, groupByCity, locate } from '../src/lib/geo/locate.js';

// Echte Ortstexte der Live-Seite (Stand 05.12.2026)
test('Echte Ortstexte werden den Städten zugeordnet (AC-7)', () => {
  const cases = {
    'London, GB': ['London'],
    'Munich, DE': ['München'],
    'München, Germany': ['München'],
    'Konferenzzentrum München (Lazarettstraße 33, 80636 München)': ['München'],
    'Garching bei München, DE': ['Garching bei München'],
    'Frankfurt am Main': ['Frankfurt am Main'],
    'Hotel nhow Frankfurt': ['Frankfurt am Main'],
    'Amsterdam, Noord-Holland': ['Amsterdam'],
    'Warszawa, Województwo mazowieckie': ['Warschau'],
    'København, Denmark': ['Kopenhagen'],
    'Budapest, Ungarn': ['Budapest'],
    'Oslo, Oslo': ['Oslo'],
    'BDO Office Essen & Zeche Zollverein': ['Essen'],
    'McKinsey Alpine University in Kitzbühel': ['Kitzbühel'],
    'Hampshire / United Kingdom': ['Hampshire'],
    'Leinfelden-Echterdingen, DE': ['Leinfelden-Echterdingen'],
    'Schloss Montabaur': ['Montabaur'],
    'Collegium Glashütten': ['Glashütten'],
    'Chuo City, Tokyo': ['Tokio'],
    'The Hague, NL': ['Den Haag'],
    'Caldes de Malavella, ES': ['Caldes de Malavella'],
  };
  for (const [text, expected] of Object.entries(cases)) assert.deepEqual(findCities(text), expected, text);
});

test('Mehrere Städte zählen jeweils, ein Event je Stadt nur einmal (AC-7)', () => {
  assert.deepEqual(findCities('Berlin, Düsseldorf, Frankfurt am Main, Hamburg, München und Brüssel').sort(), [
    'Berlin',
    'Brüssel',
    'Düsseldorf',
    'Frankfurt am Main',
    'Hamburg',
    'München',
  ]);
  assert.deepEqual(findCities('Düsseldorf, Düsseldorf'), ['Düsseldorf']);
});

test('Keine Treffer in Wortteilen', () => {
  assert.deepEqual(findCities('Vor Ort'), []);
  assert.deepEqual(findCities('Bernsteinzimmer, Romantikhotel'), []);
  assert.deepEqual(findCities(null), []);
});

test('Online, unbekannt oder Stadt: kein Event verschwindet (AC-8)', () => {
  assert.deepEqual(locate({ location: 'online via Zoom' }), { cities: [], online: true, unknown: false });
  assert.equal(locate({ location: 'Virtual Event, Japan' }).online, true);
  assert.equal(locate({ location: null, format: 'online' }).online, true);
  assert.equal(locate({ location: 'Vor Ort', format: 'onsite' }).unknown, true);
  assert.equal(locate({ location: '04.03.2027 | 09:00 - 17:00 Uhr' }).unknown, true);
  assert.equal(locate({ location: '' }).unknown, true);
  assert.deepEqual(locate({ location: 'Berlin, Düsseldorf, Online' }).cities.sort(), ['Berlin', 'Düsseldorf']);

  const events = [
    { id: 1, location: 'Berlin' },
    { id: 2, location: 'Berlin, DE' },
    { id: 3, location: 'London' },
    { id: 4, location: 'Online' },
    { id: 5, location: 'irgendwo' },
  ];
  const g = groupByCity(events);
  assert.deepEqual(g.cities.map((c) => [c.city, c.events.length]), [['Berlin', 2], ['London', 1]]);
  assert.equal(g.online.length, 1);
  assert.equal(g.unknown.length, 1);
});

test('Städtetabelle: gültige Koordinaten, keine doppelten Schreibweisen', () => {
  const aliases = CITIES.flatMap((c) => c.aliases.map((a) => a.toLowerCase()));
  assert.equal(new Set(aliases).size, aliases.length);
  for (const c of CITIES) assert.ok(Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180, c.name);
});

test('Einwilligung: nur auf Wunsch gespeichert, widerrufbar, ohne Speicher kein Fehler (AC-4)', () => {
  const data = new Map();
  const storage = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
  assert.equal(hasStoredConsent(storage), false);
  storeConsent(storage);
  assert.equal(data.get(CONSENT_KEY), 'ja');
  assert.equal(hasStoredConsent(storage), true);
  revokeConsent(storage);
  assert.equal(hasStoredConsent(storage), false);
  const broken = { getItem: () => { throw new Error('gesperrt'); }, setItem: () => { throw new Error(); }, removeItem: () => { throw new Error(); } };
  assert.equal(hasStoredConsent(broken), false);
  storeConsent(broken);
  revokeConsent(broken);
});
