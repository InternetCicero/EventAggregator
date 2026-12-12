// Regelbasierte Erkennung von CV-Inhalten (Spec 2026-12-11-profil-v2, Abschnitt 6.2).
// Läuft nur im Browser, ohne Netz. Ergebnis sind Vorschläge im Format von Profil v2;
// übernommen wird erst, was die Person bestätigt. Name, Kontaktdaten, Adresse und
// Geburtsdatum werden bewusst überlesen: Zeilen mit solchen Angaben fallen vorab weg.
import { fold } from '../matching/normalize.js';
import { LIMITS } from '../matching/profile.js';
import { CONTEXT_ONLY, SKILLS } from './skills.js';

export const MAX_CV_CHARS = 30000;
const MAX_LINE = 400;

// ---------- Vorbereitung ----------

const PII_PATTERNS = [
  /[\w.+-]+@[\w-]+(\.[\w-]+)+/, // E-Mail
  /(\+\d{1,3}[\s/-]?)?(\(?0\d{2,5}\)?[\s/-]?)\d{3,}[\s/-]?\d{2,}/, // Telefon
  /\b(tel|telefon|phone|mobil|mobile|handy|fax)\b/i,
  /\b(geburtsdatum|geboren|geb\.|date of birth|born|staatsangehörigkeit|nationalität|nationality|familienstand|marital)\b/i,
  /\b\d{5}\s+[A-ZÄÖÜ][a-zäöüß]+/, // PLZ und Ort
  /\b[\wäöüß-]+(straße|strasse|str\.|weg|allee|platz|gasse|ring|damm)\s*\d+/i, // Straße und Hausnummer
  /\b(https?:\/\/|www\.|linkedin\.com|xing\.com|github\.com)\S*/i,
  /\b(lebenslauf|curriculum vitae|resume|résumé)\b/i,
];

const isPii = (line) => PII_PATTERNS.some((re) => re.test(line));

function prepareLines(text) {
  return String(text ?? '')
    .slice(0, MAX_CV_CHARS)
    .replace(/\r\n?/g, '\n')
    .replace(/ /g, ' ')
    .split('\n')
    // Sehr lange Zeilen in Stücke teilen: hält die Muster unten schnell (kein Zeitfresser bei Unsinn-Eingaben)
    .flatMap((l) => (l.length > MAX_LINE ? (l.match(new RegExp(`[\\s\\S]{1,${MAX_LINE}}`, 'g')) ?? [l]) : [l]))
    .map((l) => l.replace(/\t/g, '   ').replace(/[ ]{2,}/g, (m) => (m.length >= 3 ? '   ' : ' ')).trim())
    .filter((l) => l && !isPii(l));
}

// ---------- Abschnitte ----------

const SECTIONS = [
  ['languages', /^(sprachen|sprachkenntnisse|fremdsprachen|languages?|language skills)$/],
  ['education', /^(aus- und weiterbildung|ausbildung|bildungsweg|bildung|studium|akademischer werdegang|akademische ausbildung|hochschulbildung|education|academic background|academic education)$/],
  ['experience', /^(berufserfahrung|berufliche erfahrung|praxiserfahrung|praktische erfahrung|praktika|beruflicher werdegang|werdegang|berufspraxis|experience|work experience|professional experience|employment|employment history|internships)$/],
  ['volunteering', /^(ehrenamt|ehrenamtliches engagement|engagement|soziales engagement|ausseruniversitaeres engagement|volunteering|volunteer work|extracurricular activities|extracurricular|leadership experience)$/],
  ['projects', /^(projekte|projects|ausgewaehlte projekte|selected projects)$/],
  ['skills', /^(kenntnisse|faehigkeiten|skills|kompetenzen|it kenntnisse|edv kenntnisse|edv|it|software|technical skills|it skills|sprach und it kenntnisse|weitere kenntnisse|besondere kenntnisse|qualifikationen|tools|methoden|methods)$/],
  ['interests', /^(interessen|hobbys|hobbies|interests|freizeit)$/],
  ['other', /^(persoenliche daten|kontakt|profil|ueber mich|summary|profile|about me|zertifikate|certificates|certifications|auszeichnungen|awards|stipendien|scholarships|publikationen|publications|referenzen|references)$/],
];

function sectionOf(label) {
  const key = fold(label);
  if (!key || key.length > 45) return null;
  const hit = SECTIONS.find(([, re]) => re.test(key));
  return hit ? hit[0] : null;
}

// Teilt die Zeilen in Abschnitte. Eine Zeile "Sprachen: Englisch C1" zählt zu "languages",
// ohne den laufenden Abschnitt zu wechseln.
function splitSections(lines) {
  const out = [];
  let current = 'none';
  for (const line of lines) {
    const heading = sectionOf(line.replace(/[:|•·\-–]+\s*$/, ''));
    if (heading) {
      current = heading;
      continue;
    }
    const inline = line.match(/^([^:]{2,40}):\s*(.+)$/);
    const inlineSection = inline && sectionOf(inline[1]);
    out.push({ text: inlineSection ? inline[2] : line, section: inlineSection || current, label: inline ? inline[1] : '' });
  }
  return out;
}

// ---------- Zeiträume ----------

const MONTHS = {
  jan: 1, januar: 1, january: 1, feb: 2, februar: 2, february: 2, maerz: 3, mar: 3, march: 3, mrz: 3,
  apr: 4, april: 4, mai: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oct: 10, oktober: 10, october: 10, nov: 11, november: 11,
  dez: 12, dec: 12, dezember: 12, december: 12,
};
const MONTH_WORD = '(?:jan(?:uar|uary)?|feb(?:ruar|ruary)?|m(?:ä|ae)rz|mrz|mar(?:ch)?|apr(?:il)?|mai|may|jun[ie]?|jul[iy]?|aug(?:ust)?|sep(?:t(?:ember)?)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|dez(?:ember)?|dec(?:ember)?)\\.?';
const YEAR = '(?:19[89]\\d|20\\d\\d)';
const POINT = `(?:(?:0?[1-9]|1[0-2])[./]${YEAR}|${YEAR}-(?:0[1-9]|1[0-2])|${MONTH_WORD}\\s+${YEAR}|${YEAR})`;
const OPEN_END = '(?:heute|jetzt|laufend|aktuell|dato|present|current|now|today|ongoing)';
const RANGE_RE = new RegExp(
  `(?:(seit|since)\\s+(${POINT}))|(?:(?:von\\s+|from\\s+)?(${POINT})\\s*(?:-|–|—|bis|to|until)\\s*(${POINT}|${OPEN_END}))`,
  'i',
);

function parsePoint(raw) {
  const s = raw.trim().toLowerCase().replace(/\.$/, '');
  let m = s.match(/^(\d{1,2})[./](\d{4})$/);
  if (m) return { y: Number(m[2]), m: Number(m[1]) };
  m = s.match(/^(\d{4})-(\d{2})$/);
  if (m) return { y: Number(m[1]), m: Number(m[2]) };
  m = s.match(/^([a-zäöü]+)\.?\s+(\d{4})$/);
  if (m) {
    const month = MONTHS[fold(m[1])] || MONTHS[fold(m[1]).slice(0, 3)];
    return { y: Number(m[2]), m: month || null };
  }
  m = s.match(/^(\d{4})$/);
  if (m) return { y: Number(m[1]), m: null };
  return null;
}

// { start, end, current, rest } oder null; rest ist die Zeile ohne den Zeitraum
function findRange(line) {
  const m = line.match(RANGE_RE);
  if (!m) return null;
  const trim = (t) => t.replace(/^[\s,|:–-]+|[\s,|:–-]+$/g, '').trim();
  // Steht der Zeitraum mitten in der Zeile, trennt " | " die beiden Teile (z. B. Rolle | Organisation)
  const rest = [trim(line.slice(0, m.index)), trim(line.slice(m.index + m[0].length))].filter(Boolean).join(' | ');
  if (m[1]) return { start: parsePoint(m[2]), end: null, current: true, rest };
  const endOpen = new RegExp(`^${OPEN_END}$`, 'i').test(m[4].trim());
  return { start: parsePoint(m[3]), end: endOpen ? null : parsePoint(m[4]), current: endOpen, rest };
}

const monthOf = (p) => (p && p.m ? `${p.y}-${String(p.m).padStart(2, '0')}` : null);

// Zeilen eines Abschnitts in Einträge teilen: Ein Eintrag beginnt mit einer Zeile, die einen Zeitraum enthält
function blocks(rows) {
  const out = [];
  for (const row of rows) {
    const range = findRange(row.text);
    if (range) out.push({ range, lines: range.rest ? [range.rest] : [] });
    else if (out.length) out[out.length - 1].lines.push(row.text);
  }
  return out;
}

const isBullet = (l) => /^[•·▪●◦*\-–]\s*/.test(l);
const stripBullet = (l) => l.replace(/^[•·▪●◦*\-–]\s*/, '').trim();
const clip = (s, max = 80) => s.replace(/\s+/g, ' ').trim().slice(0, max);

// ---------- Studium ----------

const DEGREE_RULES = [
  ['Promotion', /\b(promotion|doktorand(in)?|ph\.?\s?d\.?|dr\.\s?rer|doctorate)\b/i],
  ['Staatsexamen', /\b(staatsexamen|erste juristische pr(ü|ue)fung|state examination)\b/i],
  ['Diplom', /\b(diplom|dipl\.-?\s?\w+)\b/i],
  ['Master', /\b(master|m\.\s?sc\.?|msc|m\.\s?a\.|m\.\s?eng\.?|m\.\s?ed\.?|mba|ll\.\s?m\.?)(?![a-z])/i],
  ['Bachelor', /\b(bachelor|b\.\s?sc\.?|bsc|b\.\s?a\.|b\.\s?eng\.?|b\.\s?ed\.?|ll\.\s?b\.?)(?![a-z])/i],
];
const UNIVERSITY_RE = /(universit(ä|ae)t|university|universit(é|e)|hochschule|business school|school of|college|akademie|institut|\b(TU|TH|FH|LMU|RWTH|KIT|ETH|HHL|WHU|EBS|ESCP|HEC|LSE|LBS|INSEAD|IE)\b)/i;
const SCHOOL_RE = /\b(abitur|gymnasium|realschule|gesamtschule|oberschule|high school|a-levels|fachabitur|mittlere reife)\b/i;
const SUBJECT_AFTER = /(?:bachelor|master)\s+of\s+(?:science|arts|engineering|laws|education|business administration)\s+(?:in\s+)?([^,|(]+)/i;

function subjectOf(text, degreeMatch) {
  let m = text.match(SUBJECT_AFTER);
  if (m) return clip(m[1]);
  m = text.match(/\b(?:studium|studiengang)\s+(?:der\s+|des\s+|in\s+)?([^,|(]+)/i);
  if (m) return clip(m[1].replace(/\s+(an der|an|at)\s+.*$/i, '').replace(/\b(staatsexamen|bachelor|master)\b/gi, ''));
  if (degreeMatch) {
    const after = text.slice(degreeMatch.index + degreeMatch[0].length).replace(/^[\s:,.()-]+/, '');
    const subject = after.split(/,|\||\(|\s+(?:an der|an|at|@)\s+/i)[0];
    if (subject && !UNIVERSITY_RE.test(subject)) return clip(subject);
  }
  return '';
}

function universityOf(text) {
  const parts = text.split(/,|\||\s+(?:an der|an|at|@)\s+|\s{3,}/i).map((p) => p.trim());
  const hit = parts.find((p) => UNIVERSITY_RE.test(p));
  return hit ? clip(hit.replace(/^(der|die|the)\s+/i, '')) : '';
}

function studyFrom(text, range) {
  if (SCHOOL_RE.test(text) && !UNIVERSITY_RE.test(text.replace(SCHOOL_RE, ''))) return null;
  const rule = DEGREE_RULES.find(([, re]) => re.test(text));
  const degreeMatch = rule ? text.match(rule[1]) : null;
  const university = universityOf(text);
  if (!rule && !university && !/\bstudium\b/i.test(text)) return null;
  const subject = subjectOf(text, degreeMatch);
  if (!subject && !university) return null;
  return {
    degree: rule ? rule[0] : null,
    subject,
    university,
    startYear: range?.start?.y ?? null,
    endYear: range && !range.current ? range.end?.y ?? null : null,
    current: Boolean(range?.current),
  };
}

function parseStudy(rows, allRows) {
  const source = rows.length ? rows : allRows.filter((r) => /\b(studium|studiengang|universit|hochschule|bachelor|master|staatsexamen|b\.\s?sc|m\.\s?sc)\b/i.test(r.text));
  const out = [];
  const entries = rows.length ? blocks(rows) : source.map((r) => ({ range: findRange(r.text), lines: [findRange(r.text)?.rest || r.text] }));
  for (const b of entries) {
    const text = b.lines.filter((l) => !isBullet(l)).slice(0, 3).join(', ');
    const item = studyFrom(text, b.range);
    if (item) out.push(item);
  }
  return out;
}

// ---------- Erfahrung ----------

const ORG_RE = /\b(gmbh|ag|se|kg|kgaa|ohg|gbr|mbb|partg|e\.\s?v\.|ev|inc|ltd|llc|llp|plc|corp|co\.|group|gruppe|holding|bank|consulting|partners?|capital|ventures|kanzlei|rechtsanw(ä|ae)lte|universit(ä|ae)t|university|institut|stiftung|foundation|verein|startup|start-up)\b/i;
const KIND_RULES = [
  ['Werkstudent', /\b(werkstudent(in)?|working student|studentische (aushilfe|hilfskraft)|hiwi|student assistant)\b/i],
  ['Praktikum', /\b(praktik(um|ant|antin)|intern(ship)?|summer (analyst|associate|intern)|trainee|hospitation)\b/i],
  ['Ehrenamt', /\b(ehrenamt(lich)?|volunteer|vorstand|mitglied)\b/i],
  ['Projekt', /\b(projekt|project)\b/i],
];

function roleAndOrg(head, next) {
  const parts = head.split(/\s+(?:bei|at|@|für|for)\s+|,|\||\s+[–—-]\s+|\s{3,}/i).map((p) => p.trim()).filter(Boolean);
  let orgIndex = parts.findIndex((p) => ORG_RE.test(p));
  let role = '';
  let organization = '';
  if (orgIndex >= 0) {
    organization = parts[orgIndex];
    role = parts.find((p, i) => i !== orgIndex && i < 2 && !ORG_RE.test(p)) || '';
  } else if (parts.length >= 2) {
    [role, organization] = parts;
  } else {
    role = parts[0] || '';
  }
  // Organisation in der nächsten Zeile ("Werkstudent Data" / "Muster Bank AG, Frankfurt")
  if (!organization && next && !isBullet(next) && next.length <= 100) {
    organization = next.split(/,|\|/)[0].trim();
  }
  return { role: clip(role), organization: clip(organization) };
}

function experienceKind(text, section) {
  const rule = KIND_RULES.find(([, re]) => re.test(text));
  if (rule) return rule[0];
  if (section === 'volunteering') return 'Ehrenamt';
  if (section === 'projects') return 'Projekt';
  return null;
}

function parseExperience(rowsBySection, allRows, skillMatcher) {
  const out = [];
  const take = (rows, section) => {
    for (const b of blocks(rows)) {
      const head = b.lines.find((l) => !isBullet(l)) || '';
      const next = b.lines[b.lines.indexOf(head) + 1];
      const { role, organization } = roleAndOrg(head, next);
      if (!role && !organization) continue;
      const fullText = b.lines.join(' ');
      if (section === 'none' && !KIND_RULES.some(([, re]) => re.test(fullText)) && !ORG_RE.test(fullText)) continue;
      if (section === 'none' && (studyFrom(fullText, b.range) || SCHOOL_RE.test(fullText))) continue;
      out.push({
        kind: experienceKind(`${head} ${next || ''}`, section),
        organization,
        role,
        startMonth: monthOf(b.range.start),
        endMonth: b.range.current ? null : monthOf(b.range.end),
        current: b.range.current,
        keywords: skillMatcher(b.lines.map(stripBullet).join('\n')).slice(0, LIMITS.experienceKeywords).map((s) => s.name),
      });
    }
  };
  take(rowsBySection.experience, 'experience');
  take(rowsBySection.volunteering, 'volunteering');
  take(rowsBySection.projects, 'projects');
  if (!out.length) take(allRows.filter((r) => r.section === 'none'), 'none');
  return out.slice(0, LIMITS.experience);
}

// ---------- Fähigkeiten ----------

const SKILL_LEVEL_RULES = [
  [3, /\b(sehr gut(e|en)?|exzellent(e)?|experte|expert|advanced|fortgeschritten(e)?|proficient|excellent|verhandlungssicher)\b/i],
  [2, /\b(gut(e|en)?|good|solid(e)?|sicher(e)?|intermediate|routiniert)\b/i],
  [1, /\b(grundkenntnisse|grundlagen|basis|basic|beginner|einsteiger|erste erfahrungen?)\b/i],
];
const levelOfText = (t) => SKILL_LEVEL_RULES.find(([, re]) => re.test(t))?.[0] ?? null;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termRe = (name) => new RegExp(`(?<![\\p{L}\\p{N}+#])${escapeRe(name)}(?![\\p{L}\\p{N}+#])`, 'iu');
const CONTEXT_SET = new Set(CONTEXT_ONLY.map((s) => s.toLowerCase()));
const ALL_TERMS = [...new Set([...SKILLS, ...CONTEXT_ONLY])].map((name) => ({ name, re: termRe(name), contextOnly: CONTEXT_SET.has(name.toLowerCase()) }));

// Findet Begriffe der Liste; inSkillsSection erlaubt auch mehrdeutige Begriffe wie "R" oder "Go"
function makeSkillMatcher() {
  return (text, inSkillsSection = false) => {
    const found = [];
    for (const t of ALL_TERMS) {
      if (t.contextOnly && !inSkillsSection) continue;
      const m = text.match(t.re);
      if (m) found.push({ name: t.name, index: m.index });
    }
    // Längere Begriffe vor enthaltenen kürzeren ("Power BI" schluckt nicht "BI", "MS Office" vor "Office")
    return found
      .filter((f) => !found.some((g) => g !== f && g.name.length > f.name.length && termRe(f.name).test(g.name)))
      .sort((a, b) => a.index - b.index);
  };
}

function parseSkills(rowsBySection, allText, languageNames, matcher) {
  const skills = new Map(); // fold(name) -> { name, level }
  const add = (name, level) => {
    const key = fold(name);
    if (!key || languageNames.has(key)) return;
    const old = skills.get(key);
    if (!old) skills.set(key, { name, level });
    else if (level && !old.level) old.level = level;
  };
  // Kenntnisse-Abschnitt: Einträge mit Niveau, auch Begriffe außerhalb der Liste
  for (const row of rowsBySection.skills) {
    const lineLevel = row.label ? levelOfText(row.label) : null;
    for (const segment of row.text.split(/\s*\|\s*|;\s*/)) {
      const labelled = segment.match(/^([^:]{2,30}):\s*(.+)$/);
      const segLevel = labelled ? levelOfText(labelled[1]) : null;
      const body = labelled ? labelled[2] : segment;
      for (const raw of body.split(/,\s*|\s*[•·]\s*|\s+und\s+|\s+and\s+/)) {
        const inParens = raw.match(/\(([^)]*)\)/);
        const dashLevel = raw.match(/\s+[–—-]\s+(.+)$/);
        const level = (inParens && levelOfText(inParens[1])) || (dashLevel && levelOfText(dashLevel[1])) || segLevel || lineLevel;
        const name = raw.replace(/\([^)]*\)/g, '').replace(/\s+[–—-]\s+.+$/, '').trim();
        const known = matcher(name, true);
        if (known.length) known.forEach((k) => add(k.name, level));
        else if (name.length >= 2 && name.length <= 40 && !/\d{3,}/.test(name) && name.split(/\s+/).length <= 4 && !levelOfText(name)) add(name, level);
      }
    }
  }
  // Übriger Text: nur Begriffe der Liste
  for (const k of matcher(allText)) add(k.name, null);
  return [...skills.values()].slice(0, LIMITS.skills);
}

// ---------- Sprachen ----------

const LANGUAGES = [
  ['Deutsch', ['deutsch', 'german']], ['Englisch', ['englisch', 'english']], ['Französisch', ['franzoesisch', 'french']],
  ['Spanisch', ['spanisch', 'spanish']], ['Italienisch', ['italienisch', 'italian']], ['Portugiesisch', ['portugiesisch', 'portuguese']],
  ['Russisch', ['russisch', 'russian']], ['Chinesisch', ['chinesisch', 'chinese', 'mandarin']], ['Japanisch', ['japanisch', 'japanese']],
  ['Koreanisch', ['koreanisch', 'korean']], ['Arabisch', ['arabisch', 'arabic']], ['Türkisch', ['tuerkisch', 'turkish']],
  ['Polnisch', ['polnisch', 'polish']], ['Niederländisch', ['niederlaendisch', 'dutch']], ['Schwedisch', ['schwedisch', 'swedish']],
  ['Norwegisch', ['norwegisch', 'norwegian']], ['Dänisch', ['daenisch', 'danish']], ['Finnisch', ['finnisch', 'finnish']],
  ['Tschechisch', ['tschechisch', 'czech']], ['Ungarisch', ['ungarisch', 'hungarian']], ['Griechisch', ['griechisch', 'greek']],
  ['Hindi', ['hindi']], ['Ukrainisch', ['ukrainisch', 'ukrainian']], ['Rumänisch', ['rumaenisch', 'romanian']],
  ['Kroatisch', ['kroatisch', 'croatian']], ['Serbisch', ['serbisch', 'serbian']], ['Bulgarisch', ['bulgarisch', 'bulgarian']],
  ['Persisch', ['persisch', 'farsi', 'persian']], ['Hebräisch', ['hebraeisch', 'hebrew']], ['Vietnamesisch', ['vietnamesisch', 'vietnamese']],
  ['Latein', ['latein', 'latin', 'latinum']], ['Slowakisch', ['slowakisch', 'slovak']], ['Slowenisch', ['slowenisch', 'slovenian']],
];
const LANGUAGE_LEVEL_RULES = [
  [null, /\b([abc][12])\b/i, (m) => m[1].toUpperCase()],
  ['Muttersprache', /\b(muttersprache|muttersprachlich|native|mother tongue|erstsprache)\b/i],
  ['C2', /\b(bilingual|zweisprachig)\b/i],
  ['C1', /\b(verhandlungssicher|flie(ß|ss)end|fluent|business fluent|sehr gut(e)?|very good|advanced|proficient)\b/i],
  ['B2', /\b(gut(e)?|good|upper intermediate)\b/i],
  ['B1', /\b(konversationssicher|conversational|intermediate|mittel)\b/i],
  ['A2', /\b(grundkenntnisse|basic|basis|schulkenntnisse|elementary|beginner|anf(ä|ae)nger)\b/i],
];
const LANGUAGE_KEYS = new Set(LANGUAGES.flatMap(([, keys]) => keys));

function languageLevel(text) {
  for (const [level, re, pick] of LANGUAGE_LEVEL_RULES) {
    const m = text.match(re);
    if (m) return pick ? pick(m) : level;
  }
  return null;
}

function parseLanguages(rows) {
  const out = new Map();
  for (const row of rows) {
    // Ein Segment je Sprache: "Englisch (C1)", "German – fluent", "Englisch verhandlungssicher"
    for (const seg of row.text.split(/,\s*|;\s*|\s*\|\s*|\s*[•·]\s*/)) {
      const words = fold(seg).split(' ');
      const hit = LANGUAGES.find(([, keys]) => keys.some((k) => words.includes(k)));
      if (!hit || out.has(hit[0])) continue;
      out.set(hit[0], { name: hit[0], level: languageLevel(seg) });
    }
  }
  return [...out.values()].slice(0, LIMITS.languages);
}

// ---------- Interessen ----------

const CATEGORY_HINTS = {
  Consulting: ['consulting', 'beratung', 'unternehmensberatung', 'strategieberatung', 'management consulting'],
  'Banking & Finance': ['bank', 'banking', 'finance', 'finanzen', 'investment banking', 'private equity', 'asset management', 'corporate finance', 'm a', 'fintech'],
  'Start-up & Venture Capital': ['start up', 'startup', 'start ups', 'startups', 'gruendung', 'entrepreneurship', 'venture capital', 'founder'],
  Hackathon: ['hackathon', 'hackathons'],
  Legal: ['jura', 'rechtswissenschaft', 'rechtswissenschaften', 'law', 'kanzlei', 'wirtschaftskanzlei', 'legal', 'rechtsanwaelte'],
  'Corporate & Industry': ['industrie', 'automotive', 'automobilindustrie', 'maschinenbau', 'konzern', 'industry'],
};

function parseInterests(allText, categories) {
  const words = ` ${fold(allText)} `;
  const known = new Set(categories);
  return Object.entries(CATEGORY_HINTS)
    .filter(([cat, hints]) => (!categories.length || known.has(cat)) && hints.some((h) => words.includes(` ${h} `)))
    .map(([cat]) => cat);
}

// ---------- Gesamtergebnis ----------

const EMPTY_SECTIONS = () => ({ none: [], education: [], experience: [], volunteering: [], projects: [], skills: [], languages: [], interests: [], other: [] });

export function parseCv(text, { categories = [] } = {}) {
  const lines = prepareLines(text);
  const rows = splitSections(lines);
  const bySection = EMPTY_SECTIONS();
  for (const r of rows) bySection[r.section].push(r);

  const matcher = makeSkillMatcher();
  const study = parseStudy(bySection.education, bySection.none).slice(0, LIMITS.study);
  const experience = parseExperience(bySection, rows, matcher);
  // Sprachen: im Sprachen-Abschnitt, sonst in Kenntnissen, sonst überall
  const languageRows = bySection.languages.length ? bySection.languages : bySection.skills.length ? bySection.skills : rows;
  const languages = parseLanguages(languageRows);
  const languageNames = new Set([...LANGUAGE_KEYS, ...languages.map((l) => fold(l.name))]);
  const textForSkills = rows.filter((r) => !['skills', 'languages', 'interests'].includes(r.section)).map((r) => r.text).join('\n');
  const skills = parseSkills(bySection, textForSkills, languageNames, matcher);
  const interests = parseInterests(rows.map((r) => r.text).join('\n'), categories);

  return {
    study,
    experience,
    skills,
    languages,
    categories: interests,
    sectionsFound: Object.keys(bySection).filter((k) => k !== 'none' && bySection[k].length),
  };
}

// Hat die Erkennung überhaupt etwas gefunden?
export function isEmptyResult(r) {
  return !r || !(r.study.length || r.experience.length || r.skills.length || r.languages.length || r.categories.length);
}
