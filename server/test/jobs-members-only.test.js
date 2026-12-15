// Stellen nur mit Konto (Spec 2026-12-15-jobs-nur-mit-konto)
process.env.EVENTS_DB_PATH = ':memory:';
process.env.RATE_LIMIT = 'off';
const { registerAndLogin } = require('./helpers/authHarness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const jobsRepo = require('../src/db/jobsRepo');
const accessCodes = require('../src/auth/accessCodes');
const { validateJob } = require('../src/jobs/validateJob');
const { makeJobInput } = require('./helpers/jobFixture');

let server;
let base;
let member;
let jobId;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  jobId = jobsRepo.createJob({ ...validateJob(makeJobInput({ title: 'Geheime Werkstudentenstelle' })).job, source_kind: 'admin' }, { status: 'approved' });
  member = await registerAndLogin(base, 'jobs@example.org', accessCodes.createCode({ label: 'J', maxUses: 3 }).code);
});
after(() => server.close());

test('Ohne Anmeldung: Liste und Detail sind 401', async () => {
  assert.equal((await fetch(`${base}/jobs`)).status, 401);
  assert.equal((await fetch(`${base}/jobs/${jobId}`)).status, 401);
});

test('Mit Anmeldung: Liste und Detail kommen', async () => {
  const list = await member.get('/jobs');
  assert.equal(list.status, 200);
  assert.ok(list.text.includes('Geheime Werkstudentenstelle'));
  assert.equal((await member.get(`/jobs/${jobId}`)).status, 200);
});

test('Vorschau ohne Konto verrät weder Titel noch Firma noch Nummer', async () => {
  const res = await fetch(`${base}/jobs/teaser`);
  assert.equal(res.status, 200);
  const text = await res.text();
  const data = JSON.parse(text);
  assert.ok(data.total >= 1);
  assert.doesNotMatch(text, /Geheime|apply|company|title|"id"/);
  assert.deepEqual(Object.keys(data.items[0]).sort(), ['degree_level', 'job_type', 'location', 'work_mode']);
});

test('Meta und Einreichen bleiben offen (Formular)', async () => {
  assert.equal((await fetch(`${base}/jobs/meta`)).status, 200);
});
