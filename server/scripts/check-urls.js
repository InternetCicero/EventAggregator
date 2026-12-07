// Listet vorhandene Einträge, deren URL keine gültige http(s)-Adresse ist (nur lesen, ändert nichts).
// Aufruf auf der VM:  cd /opt/eventaggregator/server && node scripts/check-urls.js
require('dotenv').config({ quiet: true });
const db = require('../src/db/index');
const { normalizeHttpUrl } = require('../src/lib/url');

const CHECKS = [
  ['events', 'url', 'id, title'],
  ['events', 'image_url', 'id, title'],
  ['event_listings', 'url', 'event_id AS id, source AS title'],
  ['jobs', 'apply_url', 'id, title'],
  ['companies', 'website', 'id, name AS title'],
  ['sources', 'list_url', 'id, name AS title'],
];

let bad = 0;
for (const [table, column, label] of CHECKS) {
  const rows = db.prepare(`SELECT ${label}, ${column} AS value FROM ${table} WHERE ${column} IS NOT NULL AND ${column} != ''`).all();
  for (const row of rows) {
    if (normalizeHttpUrl(row.value) === null) {
      bad += 1;
      console.log(`${table}.${column} #${row.id} "${row.title}": ${String(row.value).slice(0, 120)}`);
    }
  }
}
console.log(bad ? `\n${bad} Eintrag/Einträge mit unzulässiger URL (im Admin prüfen und korrigieren).` : 'Alle URLs sind gültige http(s)-Adressen.');
