// Schutz: Testdateien, die die App oder die Datenbank laden, müssen eine Datenbank im Speicher nutzen.
// Sonst teilen sich parallel laufende Testprozesse die Datei server/data/events.db und stören sich
// (Migrationen kollidieren, Tests löschen Daten der Entwicklungsdatenbank).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Jede Testdatei, die App oder Datenbank lädt, setzt EVENTS_DB_PATH', () => {
  const dir = __dirname;
  const offenders = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.test.js') && f !== path.basename(__filename))) {
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    const loadsApp = /require\((?:'|")\.\.\/src\/(app|db\/|routes\/|index)/.test(source);
    if (loadsApp && !/process\.env\.EVENTS_DB_PATH\s*=/.test(source)) offenders.push(file);
  }
  assert.deepEqual(offenders, [], `diese Testdateien brauchen process.env.EVENTS_DB_PATH = ':memory:' ganz oben`);
});
