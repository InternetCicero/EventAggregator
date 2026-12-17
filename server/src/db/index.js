const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Tests setzen EVENTS_DB_PATH auf eine temporäre Datei (z.B. ":memory:"),
// damit sie nicht die echte data/events.db anfassen. Ohne die Variable
// verhält sich das Modul wie bisher.
const dbPath = process.env.EVENTS_DB_PATH || path.join(__dirname, '..', '..', 'data', 'events.db');
if (dbPath !== ':memory:') {
  const dataDir = path.dirname(dbPath);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(dbPath);
if (dbPath !== ':memory:') {
  try {
    fs.chmodSync(dbPath, 0o600); // enthält Konten-Daten: nur der Dienstbenutzer (WAL-Dateien erben die Rechte)
  } catch {
    /* Dateirechte nicht setzbar (z. B. Windows): kein Abbruch */
  }
}
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  format TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT,
  location TEXT,
  url TEXT,
  image_url TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'pending',
  submitter_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS event_tags (
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, tag_id)
);

-- Weitere Quellen, bei denen dasselbe Event ebenfalls gelistet ist
-- ("Auch bei: ..."), siehe duplicates.js.
CREATE TABLE IF NOT EXISTS event_listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  url TEXT,
  title TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (event_id, source)
);

CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  base_url TEXT NOT NULL,
  list_url TEXT NOT NULL,
  item_selector TEXT NOT NULL,
  title_selector TEXT NOT NULL,
  date_selector TEXT,
  location_selector TEXT,
  link_selector TEXT,
  link_attr TEXT DEFAULT 'href',
  description_selector TEXT,
  category TEXT NOT NULL DEFAULT 'Sonstiges',
  default_tags TEXT DEFAULT '',
  render_js INTEGER NOT NULL DEFAULT 0,
  next_selector TEXT,
  max_pages INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  last_run_status TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_events_start_date ON events(start_date);
CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);

-- Jobs & Praktika (siehe docs/specs/2026-10-04-jobs-praktika.md)
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  website TEXT,
  sector TEXT,
  size_bucket TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  job_type TEXT NOT NULL,
  degree_level TEXT,
  min_semester INTEGER,
  location TEXT,
  work_mode TEXT,
  start_date TEXT,
  duration_months INTEGER,
  paid TEXT NOT NULL DEFAULT 'unknown',
  salary_min INTEGER,
  salary_max INTEGER,
  languages TEXT DEFAULT '',
  apply_url TEXT,
  apply_email TEXT,
  deadline TEXT,
  vibe TEXT,
  answers TEXT,
  referrer_name TEXT,
  referrer_note TEXT,
  contact_name TEXT,
  contact_role TEXT,
  contact_decides INTEGER,
  contact_email TEXT,
  contact_consent INTEGER NOT NULL DEFAULT 0,
  source_kind TEXT NOT NULL DEFAULT 'member',
  status TEXT NOT NULL DEFAULT 'pending',
  submitter_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_company ON jobs(company_id);
`);

const sourceColumns = db.prepare("PRAGMA table_info(sources)").all().map((c) => c.name);
if (!sourceColumns.includes('render_js')) {
  db.exec('ALTER TABLE sources ADD COLUMN render_js INTEGER NOT NULL DEFAULT 0');
}

// Blätter-Funktion: Selektor des "Nächste Seite"-Buttons und wie viele Seiten
// höchstens eingelesen werden (1 = nur die erste Seite, wie bisher).
if (!sourceColumns.includes('next_selector')) {
  db.exec('ALTER TABLE sources ADD COLUMN next_selector TEXT');
}
if (!sourceColumns.includes('max_pages')) {
  db.exec('ALTER TABLE sources ADD COLUMN max_pages INTEGER NOT NULL DEFAULT 1');
}

const eventColumns = db.prepare('PRAGMA table_info(events)').all().map((c) => c.name);
if (!eventColumns.includes('format')) {
  db.exec('ALTER TABLE events ADD COLUMN format TEXT');
}
// Verweis auf das ähnliche (frühere) Event, wenn dieses als mögliches
// Duplikat erkannt wurde (siehe duplicates.js).
if (!eventColumns.includes('duplicate_of')) {
  db.exec('ALTER TABLE events ADD COLUMN duplicate_of INTEGER');
}

// Einmalige Migration (PRAGMA user_version als simpler Versionszähler, kein
// extra Tabelle nötig): die Kategorie-Liste wurde von generischen
// Event-Kategorien auf eine Business-/Karriere-fokussierte Taxonomie
// umgestellt (siehe categories.js), und das neue "format"-Feld
// (online/vor Ort) wird für bestehende Events nachträglich befüllt.
// Läuft bewusst nur einmal, damit spätere manuelle Korrekturen im
// Admin-Bereich bei einem Neustart nicht wieder überschrieben werden.
const CURRENT_SCHEMA_VERSION = 22;
const { user_version: schemaVersion } = db.prepare('PRAGMA user_version').get();

// Alte Kategorie -> bester Startpunkt im neuen System, falls keine
// Titel-Schlüsselwörter (classifyCategory) eine treffendere Kategorie
// finden. Bereits gültige neue Namen bilden auf sich selbst ab.
const OLD_TO_NEW_FALLBACK = {
  'Business & Networking': 'Sonstiges',
  Workshop: 'Workshop & Case Study',
  Musik: 'Sonstiges',
  Kultur: 'Sonstiges',
  Sport: 'Sonstiges',
  Markt: 'Sonstiges',
  'Party & Nachtleben': 'Sonstiges',
  'Familie & Kinder': 'Sonstiges',
  'Essen & Trinken': 'Sonstiges',
  'Kunst & Ausstellung': 'Sonstiges',
};

if (schemaVersion < 2) {
  const { classifyCategory, inferFormat } = require('../scraper/classify');

  const rows = db.prepare('SELECT id, title, category, location, format FROM events').all();
  const updateStmt = db.prepare('UPDATE events SET category = ?, format = ? WHERE id = ?');
  const migrate = db.transaction(() => {
    for (const row of rows) {
      const fallback = OLD_TO_NEW_FALLBACK[row.category] || row.category;
      const category = classifyCategory(row.title, fallback);
      const format = row.format || inferFormat(row.location);
      if (category !== row.category || format !== row.format) {
        updateStmt.run(category, format, row.id);
      }
    }
  });
  migrate();
}

if (schemaVersion < 3) {
  // Schritt 1 (Version 2) hat nur bestehende EVENTS neu einsortiert. Die
  // Standard-Kategorie der QUELLEN selbst (der Fallback für künftig neu
  // gescrapte Events ohne Stichwort-Treffer im Titel) blieb dabei auf dem
  // alten, inzwischen ungültigen Namen stehen (z.B. "Business & Networking"
  // bei PwC/SQUEAKER). Bekannte Quellen bekommen hier eine passende Branche,
  // alle anderen werden best möglich auf die neue Liste abgebildet.
  const validCategories = require('./categories');
  const SOURCE_NAME_OVERRIDES = {
    'HHL Leipzig Veranstaltungen': 'Bildung & Vortrag',
    'Hackathon Hub Europe': 'Workshop & Case Study',
    'PwC Karriere-Events': 'Consulting',
    'SQUEAKER Karriere-Events': 'Consulting',
    'Deloitte Recruiting-Events': 'Consulting',
    'Strategy& (PwC) Karriere-Events': 'Consulting',
    'Roland Berger Events': 'Consulting',
    // e-fellows.net listet Events aus allen Branchen (Consulting, Banking,
    // Start-ups, Hackathons, Stipendien) in einem Feed — "Sonstiges" als
    // Fallback, die Stichwort-Klassifizierung sortiert die meisten Titel
    // beim nächsten Scrape-Lauf ohnehin automatisch treffender ein.
    'e-fellows.net Events': 'Sonstiges',
  };

  const sources = db.prepare('SELECT id, name, category FROM sources').all();
  const updateSourceStmt = db.prepare('UPDATE sources SET category = ? WHERE id = ?');
  const migrateSources = db.transaction(() => {
    for (const source of sources) {
      const category =
        SOURCE_NAME_OVERRIDES[source.name] ||
        OLD_TO_NEW_FALLBACK[source.category] ||
        (validCategories.includes(source.category) ? source.category : 'Sonstiges');
      if (category !== source.category) {
        updateSourceStmt.run(category, source.id);
      }
    }
  });
  migrateSources();
}

if (schemaVersion < 4) {
  // Events, die zwischen der alten Kategorie-Umstellung (Version 2, pro
  // Event) und der Korrektur der Quellen-Standardkategorie (Version 3)
  // gescraped wurden, landeten mit dem damaligen Fallback "Sonstiges" in
  // der DB, obwohl ihre Quelle inzwischen eine treffendere Branche hat
  // (z.B. "Consulting" bei PwC). Gezielter Nachlauf nur für "Sonstiges"
  // -Events mit bekannter Quelle — absichtlich manuell gesetzte "Sonstiges"
  // -Events (z.B. über das Einreichungsformular, source='manual') bleiben
  // unberührt, weil es dafür keinen passenden Quellen-Eintrag gibt.
  const { classifyCategory } = require('../scraper/classify');

  const rows = db
    .prepare(
      `SELECT e.id, e.title, e.category, s.category AS source_category
       FROM events e
       JOIN sources s ON s.name = e.source
       WHERE e.category = 'Sonstiges'`,
    )
    .all();
  const updateStmt = db.prepare('UPDATE events SET category = ? WHERE id = ?');
  const reclassify = db.transaction(() => {
    for (const row of rows) {
      const category = classifyCategory(row.title, row.source_category);
      if (category !== row.category) updateStmt.run(category, row.id);
    }
  });
  reclassify();
}

if (schemaVersion < 5) {
  // "Hackathon" ist jetzt eine eigene Kategorie (vorher Teil von "Workshop &
  // Case Study"). Die Hackathon-Hub-Quelle bekommt sie als Standard, und
  // bestehende Events, die bisher unter "Workshop & Case Study" liefen,
  // werden einmalig neu eingeordnet: Titel mit Hackathon-Stichwort gehen per
  // classifyCategory dorthin, Events der Hackathon-Quelle ohne Stichwort
  // (z.B. "Student Competition 2026") über den Quellen-Fallback. Alle
  // anderen "Workshop & Case Study"-Events (z.B. Case-Interview-Workshops
  // von SQUEAKER) behalten ihre Kategorie, ebenso manuell zugeordnete
  // Events in anderen Kategorien.
  const { classifyCategory } = require('../scraper/classify');

  const migrate = db.transaction(() => {
    db.prepare(
      "UPDATE sources SET category = 'Hackathon' WHERE name = 'Hackathon Hub Europe' OR list_url LIKE '%hackathonhub.eu%'",
    ).run();

    const rows = db
      .prepare(
        `SELECT e.id, e.title, e.category, s.category AS source_category
         FROM events e
         LEFT JOIN sources s ON s.name = e.source
         WHERE e.category = 'Workshop & Case Study'`,
      )
      .all();
    const updateStmt = db.prepare('UPDATE events SET category = ? WHERE id = ?');
    for (const row of rows) {
      const fallback = row.source_category === 'Hackathon' ? 'Hackathon' : row.category;
      const category = classifyCategory(row.title, fallback);
      if (category !== row.category) updateStmt.run(category, row.id);
    }
  });
  migrate();
}

if (schemaVersion < 6) {
  // Bereits vorhandene Duplikat-Kandidaten einmalig markieren. Das später
  // angelegte Event verweist auf das früher angelegte, bei mehreren Treffern
  // auf das ähnlichste. Es wird nichts gelöscht, abgelehnt oder sonst
  // verändert, und Events derselben Quelle werden nicht verglichen (mehrere
  // Termine einer Quelle am selben Tag sind legitim, siehe eventsRepo).
  const { classifyPair } = require('./duplicates');

  const migrate = db.transaction(() => {
    const rows = db
      .prepare('SELECT id, title, start_date, location, source FROM events ORDER BY id ASC')
      .all();
    const mark = db.prepare('UPDATE events SET duplicate_of = ? WHERE id = ?');
    rows.forEach((row, i) => {
      let best = null;
      for (const earlier of rows.slice(0, i)) {
        if (earlier.source === row.source && row.source !== 'manual') continue;
        const hit = classifyPair(row, earlier);
        if (hit && (!best || hit.similarity > best.similarity)) best = { ...hit, id: earlier.id };
      }
      if (best) mark.run(best.id, row.id);
    });
  });
  migrate();
}

// Besucherstatistik ohne personenbezogene Daten (Spec 2026-11-03-site-analytics):
// stats_views hält Einzelaufrufe nur kurz (Tageskennung statt IP), stats_daily die
// verdichteten Tageswerte. Neue Tabellen, daher keine Datenmigration (v7).
db.exec(`
  CREATE TABLE IF NOT EXISTS stats_views (
    id TEXT PRIMARY KEY,
    day TEXT NOT NULL,
    path TEXT NOT NULL,
    visitor TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    last_ping_at INTEGER NOT NULL,
    seconds INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_stats_views_day ON stats_views(day);
  CREATE TABLE IF NOT EXISTS stats_daily (
    day TEXT NOT NULL,
    path TEXT NOT NULL,
    views INTEGER NOT NULL,
    visitors INTEGER NOT NULL,
    total_seconds INTEGER NOT NULL,
    timed_views INTEGER NOT NULL,
    PRIMARY KEY (day, path)
  );
`);

// Phase 2 der Statistik (Spec 2026-11-16-statistik-dashboard, v8): nur zusätzliche Zähler.
// Stunde (Europe/Berlin) und grobe Gerätekategorie je Aufruf, nie Browserkennung oder IP.
// Beim Verdichten entstehen daraus Tageszähler (Verweildauer-Klassen, Einzelaufruf-Besucher,
// Aufrufe je Stunde und je Gerätekategorie). Ältere Tage haben dort NULL ("nicht erfasst").
const viewColumns = db.prepare('PRAGMA table_info(stats_views)').all().map((c) => c.name);
if (!viewColumns.includes('hour')) db.exec('ALTER TABLE stats_views ADD COLUMN hour INTEGER');
if (!viewColumns.includes('device')) db.exec('ALTER TABLE stats_views ADD COLUMN device TEXT');
const dailyColumns = db.prepare('PRAGMA table_info(stats_daily)').all().map((c) => c.name);
for (const col of ['dur_short', 'dur_mid', 'dur_long', 'dur_xlong', 'single_visitors']) {
  if (!dailyColumns.includes(col)) db.exec(`ALTER TABLE stats_daily ADD COLUMN ${col} INTEGER`);
}
db.exec(`
  CREATE TABLE IF NOT EXISTS stats_hourly (
    day TEXT NOT NULL,
    hour INTEGER NOT NULL,
    views INTEGER NOT NULL,
    PRIMARY KEY (day, hour)
  );
  CREATE TABLE IF NOT EXISTS stats_device (
    day TEXT NOT NULL,
    device TEXT NOT NULL,
    views INTEGER NOT NULL,
    PRIMARY KEY (day, device)
  );
`);

// Schema v9: Konten (Spec 2026-12-08-konten). Nur neue Tabellen, nichts Bestehendes wird verändert.
// Zeiten sind Millisekunden seit 1970 (UTC). E-Mail-Adressen stehen nie im Klartext in der Datei:
// email_enc ist verschlüsselt, email_hmac dient nur der Suche (siehe auth/crypto.js).
// Vor der ersten Migration eines bestehenden Bestands wird die Datei zusätzlich gesichert.
if (schemaVersion > 0 && schemaVersion < 9 && dbPath !== ':memory:') {
  const backup = `${dbPath}.vor-v9.bak`;
  if (!fs.existsSync(backup)) {
    db.prepare('VACUUM INTO ?').run(backup);
    try {
      fs.chmodSync(backup, 0o600);
    } catch {
      /* Dateirechte nicht setzbar (z. B. Windows): kein Abbruch */
    }
  }
}
db.exec(`
  CREATE TABLE IF NOT EXISTS access_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    code_hash TEXT NOT NULL UNIQUE,
    max_uses INTEGER,
    uses INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER,
    revoked_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email_enc TEXT NOT NULL,
    email_hmac TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'disabled')),
    origin_code_id INTEGER REFERENCES access_codes(id) ON DELETE SET NULL,
    origin_label TEXT,
    consent_at INTEGER,
    age_confirmed_at INTEGER,
    created_at INTEGER NOT NULL,
    activated_at INTEGER,
    last_login_at INTEGER,
    inactive_warned_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS login_challenges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email_enc TEXT NOT NULL,
    email_hmac TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('register', 'login')),
    code_hash TEXT NOT NULL,
    request_id_hash TEXT NOT NULL UNIQUE,
    ip_trunc TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    access_code_id INTEGER,
    user_id INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_challenges_email ON login_challenges(email_hmac, created_at);
  CREATE TABLE IF NOT EXISTS sessions (
    id_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    persistent INTEGER NOT NULL DEFAULT 0,
    device TEXT,
    ip_trunc TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE TABLE IF NOT EXISTS user_data (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('saved', 'profile')),
    json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, kind)
  );
  CREATE TABLE IF NOT EXISTS security_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    kind TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    ip_trunc TEXT,
    detail TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_security_log_at ON security_log(at);
`);

// Schema v10: zwei neue Scraper-Quellen (BVK Eventkalender, PE Magazin Termine).
// Nur für bestehende Datenbanken (frische Datenbanken starten ohne Quellen), und
// nur, wenn die Listen-URL noch nicht als Quelle existiert, damit eine von Hand
// angelegte oder später geänderte Quelle nie doppelt oder überschrieben wird.
// Beide Seiten sind statisches HTML (kein Browser-Rendering nötig), alle
// Ereignisse stehen auf der ersten Seite. Gescrapte Events landen als "pending".
if (schemaVersion > 0 && schemaVersion < 10) {
  const NEW_SOURCES = [
    {
      name: 'BVK Eventkalender',
      base_url: 'https://www.bvkap.de/',
      list_url: 'https://www.bvkap.de/events/eventkalender',
      item_selector: 'a.event.layout_list',
      title_selector: '.event__title',
      date_selector: '.event__meta .time',
      location_selector: '.event__meta .location',
      link_selector: null,
      description_selector: null,
      category: 'Networking',
      default_tags: 'Private Equity, Venture Capital',
    },
    {
      name: 'PE Magazin Termine',
      base_url: 'https://www.pe-magazin.de/',
      list_url: 'https://www.pe-magazin.de/termine/',
      item_selector: 'li.tribe-events-calendar-list__event-row',
      title_selector: '.tribe-events-calendar-list__event-title-link',
      date_selector: '.tribe-events-calendar-list__event-date-tag-datetime',
      location_selector: '.tribe-events-calendar-list__event-venue-title',
      link_selector: '.tribe-events-calendar-list__event-title-link',
      description_selector: '.tribe-events-calendar-list__event-description',
      category: 'Banking & Finance',
      default_tags: 'Private Equity',
    },
  ];
  const exists = db.prepare('SELECT 1 FROM sources WHERE list_url = ?');
  const insert = db.prepare(`
    INSERT INTO sources (name, base_url, list_url, item_selector, title_selector, date_selector,
      location_selector, link_selector, link_attr, description_selector, category, default_tags,
      render_js, next_selector, max_pages, active)
    VALUES (@name, @base_url, @list_url, @item_selector, @title_selector, @date_selector,
      @location_selector, @link_selector, 'href', @description_selector, @category, @default_tags,
      0, NULL, 1, 1)
  `);
  db.transaction(() => {
    for (const src of NEW_SOURCES) {
      if (!exists.get(src.list_url)) insert.run(src);
    }
  })();
}

// Schema v11 (Vision Stufe C): Teilnahmen und XP-Ledger. Neue Tabellen, bestehende Daten bleiben unberührt.
db.exec(`
  CREATE TABLE IF NOT EXISTS attendances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('going', 'attended')),
    proof_enc TEXT,
    event_title TEXT NOT NULL,
    event_start TEXT NOT NULL,
    event_category TEXT,
    created_at INTEGER NOT NULL,
    attended_at INTEGER,
    UNIQUE (user_id, event_id)
  );
  CREATE INDEX IF NOT EXISTS idx_attendances_event ON attendances(event_id, status);
  CREATE TABLE IF NOT EXISTS xp_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    ref TEXT NOT NULL,
    points INTEGER NOT NULL CHECK (points >= 0),
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, kind, ref)
  );
  CREATE INDEX IF NOT EXISTS idx_xp_user ON xp_ledger(user_id, created_at);
`);

// Schema v12 (Vision Stufe E): Sichtbarkeit, öffentliches Profil, Bestätigungen, Meldungen, Sperren.
db.exec(`
  CREATE TABLE IF NOT EXISTS member_visibility (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    asked_at INTEGER,
    show_profile INTEGER NOT NULL DEFAULT 0,
    show_attendance INTEGER NOT NULL DEFAULT 0,
    show_leaderboard INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS public_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    public_id TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    display_name_key TEXT NOT NULL UNIQUE,
    bio TEXT NOT NULL DEFAULT '',
    style_type TEXT,
    study_subject TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    goal_kinds TEXT NOT NULL DEFAULT '[]',
    hidden_by_admin INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS attendance_confirmations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attendance_id INTEGER NOT NULL REFERENCES attendances(id) ON DELETE CASCADE,
    confirmer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE (attendance_id, confirmer_user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_confirmations_confirmer ON attendance_confirmations(confirmer_user_id, event_id);
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    target_kind TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    handled_at INTEGER
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_once ON reports(reporter_user_id, target_kind, target_id) WHERE reporter_user_id IS NOT NULL;
  CREATE TABLE IF NOT EXISTS blocks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, blocked_user_id)
  );
  -- Stufe F: Vernetzen. user_a ist immer die kleinere Nutzer-Nr., damit es je Paar genau eine Zeile gibt.
  CREATE TABLE IF NOT EXISTS connections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    requested_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'declined')),
    created_at INTEGER NOT NULL,
    confirmed_at INTEGER,
    UNIQUE (user_a, user_b),
    CHECK (user_a < user_b)
  );
  CREATE INDEX IF NOT EXISTS idx_connections_b ON connections(user_b);
  CREATE INDEX IF NOT EXISTS idx_connections_requested ON connections(requested_by, created_at);
  CREATE TABLE IF NOT EXISTS connection_log (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_connection_log ON connection_log(user_id, created_at);
  -- Stufe G: Projekte und Empfehlungen
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    format TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT '',
    skills TEXT NOT NULL DEFAULT '[]',
    max_members INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'running', 'done', 'closed')),
    hidden_by_admin INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status, created_at);
  CREATE TABLE IF NOT EXISTS project_members (
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
    status TEXT NOT NULL CHECK (status IN ('applied', 'accepted', 'declined', 'left')),
    created_at INTEGER NOT NULL,
    joined_at INTEGER,
    completion_confirmed_at INTEGER,
    PRIMARY KEY (project_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members(user_id, status);
  CREATE TABLE IF NOT EXISTS recommendations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text_enc TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'withdrawn')),
    created_at INTEGER NOT NULL,
    approved_at INTEGER,
    UNIQUE (project_id, author_id, recipient_id)
  );
  CREATE INDEX IF NOT EXISTS idx_recommendations_recipient ON recommendations(recipient_id, status);
  -- Stufe J1: Einladungslinks/QR zum Vernetzen (Spec 2026-12-15-netzwerk-zielbild). Der Code selbst steht nur als Hash (Suche)
  -- und verschlüsselt (damit der Besitzer den QR erneut anzeigen kann); die Notiz ist die Herkunft ("Karrieremesse, 15.12.").
  CREATE TABLE IF NOT EXISTS invites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inviter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    token_enc TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('personal', 'event')),
    note TEXT NOT NULL DEFAULT '',
    max_uses INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    ended_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_invites_inviter ON invites(inviter_id, created_at);
  CREATE TABLE IF NOT EXISTS invite_uses (
    invite_id INTEGER NOT NULL REFERENCES invites(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (invite_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_invite_uses_user ON invite_uses(user_id, created_at);
  -- Private Notiz je Kontakt (nur für den Schreibenden, verschlüsselt)
  CREATE TABLE IF NOT EXISTS connection_notes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    other_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note_enc TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'invite')),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, other_user_id)
  );
  -- Stufe J2: Netzwerk-Einstellungen je Mitglied (Rangliste nur für Kontakte, LinkedIn-Link nur für Verbundene)
  CREATE TABLE IF NOT EXISTS member_network (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    leaderboard_contacts INTEGER NOT NULL DEFAULT 0,
    linkedin_url TEXT,
    linkedin_visible INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  -- Stufe J4: Verknüpfung mit einem Anmeldedienst (LinkedIn). Nur ein Suchwert der Kennung, nie Name oder Token.
  CREATE TABLE IF NOT EXISTS auth_identities (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('linkedin')),
    subject_key TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, provider),
    UNIQUE (provider, subject_key)
  );
  -- Stufe J6: Vorstellen ("Intro"). user_a ist immer die kleinere Nutzer-Nr. Antworten: 'yes' oder 'no'; die Note ist verschlüsselt.
  CREATE TABLE IF NOT EXISTS introductions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    introducer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL CHECK (reason IN ('ziel', 'branche', 'event', 'projekt')),
    note_enc TEXT,
    resp_a TEXT CHECK (resp_a IN ('yes', 'no')),
    resp_b TEXT CHECK (resp_b IN ('yes', 'no')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'declined')),
    created_at INTEGER NOT NULL,
    done_at INTEGER,
    UNIQUE (introducer_id, user_a, user_b),
    CHECK (user_a < user_b)
  );
  CREATE INDEX IF NOT EXISTS idx_intro_a ON introductions(user_a, status);
  CREATE INDEX IF NOT EXISTS idx_intro_b ON introductions(user_b, status);
  CREATE INDEX IF NOT EXISTS idx_intro_introducer ON introductions(introducer_id, created_at);
  -- Stufe I: freigeschaltete geschützte Ressourcen (Punkte = verdiente XP minus ausgegebene Kosten)
  CREATE TABLE IF NOT EXISTS unlocks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resource_id TEXT NOT NULL,
    cost INTEGER NOT NULL CHECK (cost >= 0),
    source TEXT NOT NULL DEFAULT 'points' CHECK (source IN ('points')),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, resource_id)
  );
`);

// Stufe J2: fester Code (ohne Ablauf, mehrfach nutzbar). Kein neuer Modus in der CHECK-Bedingung (SQLite kann sie nicht ändern,
// ohne die Tabelle samt Nutzungen neu zu bauen), sondern ein Merkmal.
const inviteColumns = db.prepare('PRAGMA table_info(invites)').all().map((c) => c.name);
if (!inviteColumns.includes('permanent')) {
  db.exec('ALTER TABLE invites ADD COLUMN permanent INTEGER NOT NULL DEFAULT 0');
}

// Stufe J3: „auffindbar“ für den Abgleich mit importierten Kontaktlisten. Gespeichert werden nur gesalzene Schlüssel (HMAC), nie E-Mail oder Adresse.
const networkColumns = db.prepare('PRAGMA table_info(member_network)').all().map((c) => c.name);
if (!networkColumns.includes('discoverable')) {
  db.exec('ALTER TABLE member_network ADD COLUMN discoverable INTEGER NOT NULL DEFAULT 0');
  db.exec('ALTER TABLE member_network ADD COLUMN match_email_key TEXT');
  db.exec('ALTER TABLE member_network ADD COLUMN match_linkedin_key TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS idx_member_network_match_email ON member_network(match_email_key) WHERE match_email_key IS NOT NULL');
  db.exec('CREATE INDEX IF NOT EXISTS idx_member_network_match_linkedin ON member_network(match_linkedin_key) WHERE match_linkedin_key IS NOT NULL');
}

// Stufe J7: „Warme Wege“. Einstellung je Mitglied und Bitten um Vorstellung über einen gemeinsamen Kontakt.
if (!networkColumns.includes('reachable')) {
  db.exec('ALTER TABLE member_network ADD COLUMN reachable INTEGER NOT NULL DEFAULT 0');
}
db.exec(`
  CREATE TABLE IF NOT EXISTS intro_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    introducer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL CHECK (reason IN ('ziel', 'branche', 'event', 'projekt')),
    note_enc TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at INTEGER NOT NULL,
    done_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_intro_requests_introducer ON intro_requests(introducer_id, status);
  CREATE INDEX IF NOT EXISTS idx_intro_requests_requester ON intro_requests(requester_id, created_at);
`);

// Stufe J8: Einladungen durch Mitglieder (5 insgesamt, ab Level 2). Ein solcher Code ist ein normaler Zugangscode mit Besitzer;
// die Herkunft (Gruppe) erbt die eingeladene Person von der einladenden. Der Klartext liegt verschlüsselt, damit ein noch offener Code erneut angezeigt werden kann.
const accessColumns = db.prepare('PRAGMA table_info(access_codes)').all().map((c) => c.name);
if (!accessColumns.includes('owner_user_id')) {
  db.exec('ALTER TABLE access_codes ADD COLUMN owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL');
  db.exec('ALTER TABLE access_codes ADD COLUMN group_code_id INTEGER');
  db.exec('ALTER TABLE access_codes ADD COLUMN group_label TEXT');
  db.exec('ALTER TABLE access_codes ADD COLUMN code_enc TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS idx_access_codes_owner ON access_codes(owner_user_id) WHERE owner_user_id IS NOT NULL');
}
const userColumns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!userColumns.includes('invite_quota')) {
  db.exec('ALTER TABLE users ADD COLUMN invite_quota INTEGER NOT NULL DEFAULT 5');
  db.exec('ALTER TABLE users ADD COLUMN invited_code_id INTEGER');
  db.exec('ALTER TABLE users ADD COLUMN invited_by INTEGER REFERENCES users(id) ON DELETE SET NULL');
}

if (schemaVersion < CURRENT_SCHEMA_VERSION) {
  db.pragma(`user_version = ${CURRENT_SCHEMA_VERSION}`);
}

db.schemaVersion = CURRENT_SCHEMA_VERSION; // für Tests und Diagnose
module.exports = db;
