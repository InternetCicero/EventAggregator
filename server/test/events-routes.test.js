// Öffentliche Event-Liste: vergangene Events standardmäßig ausblenden.
process.env.EVENTS_DB_PATH = ':memory:';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const eventsRepo = require('../src/db/eventsRepo');

let server;
let base;

function iso(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

before(async () => {
  const make = (title, start, end) =>
    eventsRepo.createEvent({ title, category: 'Sonstiges', start_date: start, end_date: end, status: 'approved' });
  make('Vorbei', `${iso(-10)}T18:00`);
  make('Heute', `${iso(0)}T09:00`);
  make('Morgen', `${iso(1)}T18:00`);
  make('Laeuft noch', `${iso(-3)}T09:00`, `${iso(2)}T18:00`);

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => server.close());

test('ohne Zeitraum: nur laufende und kommende Events', async () => {
  const titles = (await (await fetch(`${base}/events`)).json()).map((e) => e.title).sort();
  assert.deepEqual(titles, ['Heute', 'Laeuft noch', 'Morgen']);
});

test('mit eigenem "from" in der Vergangenheit sind alte Events abrufbar', async () => {
  const titles = (await (await fetch(`${base}/events?from=${iso(-30)}`)).json()).map((e) => e.title);
  assert.ok(titles.includes('Vorbei'));
});

test('/events/recent: beendete Events der letzten Tage, neueste zuerst', async () => {
  eventsRepo.createEvent({ title: 'Gestern', category: 'Sonstiges', start_date: `${iso(-1)}T18:00`, status: 'approved' });
  eventsRepo.createEvent({ title: 'Zu alt', category: 'Sonstiges', start_date: `${iso(-20)}T18:00`, status: 'approved' });
  eventsRepo.createEvent({ title: 'Wartet', category: 'Sonstiges', start_date: `${iso(-2)}T18:00`, status: 'pending' });
  const titles = (await (await fetch(`${base}/events/recent`)).json()).map((e) => e.title);
  // "Laeuft noch" endet erst in der Zukunft, "Heute" ist nicht vorbei, "Zu alt" liegt außerhalb der 14 Tage
  assert.deepEqual(titles, ['Gestern', 'Vorbei']);
});

test('/events/recent: days erweitert das Fenster, höchstens 60', async () => {
  const wide = (await (await fetch(`${base}/events/recent?days=30`)).json()).map((e) => e.title);
  assert.ok(wide.includes('Zu alt'));
  const bad = await fetch(`${base}/events/recent?days=abc`);
  assert.equal(bad.status, 200);
});

test('Ortsfilter: nur Events, deren Ort den Suchtext enthält', async () => {
  eventsRepo.createEvent({ title: 'In Berlin', category: 'Sonstiges', start_date: `${iso(1)}T10:00`, location: 'Berlin, Mitte', format: 'onsite', status: 'approved' });
  eventsRepo.createEvent({ title: 'In Köln', category: 'Sonstiges', start_date: `${iso(1)}T10:00`, location: 'Köln', format: 'onsite', status: 'approved' });
  const titles = (await (await fetch(`${base}/events?format=onsite&ort=berlin`)).json()).map((e) => e.title);
  assert.deepEqual(titles, ['In Berlin']);
});
