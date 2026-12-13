// Textvergleich für das Matching: Groß-/Kleinschreibung, Umlaute und
// Satzzeichen spielen keine Rolle, Treffer zählen nur als ganze Wörter
// (damit z. B. "EY" nicht in "Keynote" gefunden wird).

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

export function fold(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTS[c])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// needle kommt als ganzes Wort bzw. ganze Wortfolge in haystack vor
export function containsPhrase(haystack, needle) {
  const n = fold(needle);
  if (!n) return false;
  return ` ${fold(haystack)} `.includes(` ${n} `);
}

// Häufige Städte mit deutscher und englischer Schreibweise
const CITY_ALIASES = [
  ['muenchen', 'munich'],
  ['koeln', 'cologne'],
  ['wien', 'vienna'],
  ['zuerich', 'zurich'],
  ['nuernberg', 'nuremberg'],
];

export function matchesCity(location, city) {
  const c = fold(city);
  if (!c || !location) return false;
  const variants = CITY_ALIASES.find((group) => group.includes(c)) || [c];
  return variants.some((v) => containsPhrase(location, v));
}

// ---------- Synonyme und Wortstämme (für Schlagwörter, Fähigkeiten, Ziele) ----------
// Gleichbedeutende Begriffe zählen als Treffer, ebenso Wortformen ("gründen" trifft "Gründung").
// Alles steht hier an einer Stelle und lässt sich einfach erweitern.
const SYNONYM_GROUPS = [
  ['ml', 'machine learning', 'maschinelles lernen'],
  ['ki', 'ai', 'kuenstliche intelligenz', 'artificial intelligence'],
  ['m&a', 'mergers acquisitions', 'mergers and acquisitions', 'unternehmenskauf', 'fusionen'],
  ['private equity', 'pe', 'beteiligungskapital'],
  ['venture capital', 'vc', 'risikokapital', 'wagniskapital'],
  ['beratung', 'consulting', 'unternehmensberatung', 'strategieberatung', 'management consulting'],
  ['startup', 'start-up', 'gründung', 'gründer', 'entrepreneurship', 'founder'],
  ['jura', 'recht', 'rechtswissenschaft', 'law', 'legal'],
  ['data science', 'datenanalyse', 'data analytics', 'analytics', 'datenwissenschaft'],
  ['bwl', 'betriebswirtschaft', 'betriebswirtschaftslehre', 'business administration'],
  ['vwl', 'volkswirtschaft', 'volkswirtschaftslehre', 'economics'],
  ['wirtschaftsinformatik', 'information systems', 'business informatics'],
  ['informatik', 'computer science'],
  ['finanzen', 'finance', 'finanzwesen'],
  ['investment banking', 'ib'],
  ['networking', 'vernetzung', 'netzwerk', 'netzwerken'],
  ['praktikum', 'internship', 'praktikant'],
  ['werkstudent', 'working student', 'werkstudentenstelle'],
  ['karriere', 'career', 'berufseinstieg'],
  ['nachhaltigkeit', 'sustainability', 'esg'],
  ['rechnungswesen', 'accounting', 'buchhaltung'],
  ['steuern', 'tax', 'steuerberatung'],
  ['wirtschaftspruefung', 'audit'],
];

const GERMAN_ENDINGS = ['ungen', 'ung', 'ing', 'en', 'er', 'es', 'e', 'n', 's'];

// Grobe Kürzung auf den Wortstamm. Kurze Wörter (SQL, EY, Go) bleiben, wie sie sind.
function stemWord(word) {
  if (word.length <= 4) return word;
  for (const ending of GERMAN_ENDINGS) {
    if (word.endsWith(ending) && word.length - ending.length >= 4) return word.slice(0, -ending.length);
  }
  return word;
}
const stemPhrase = (text) => fold(text).split(' ').filter(Boolean).map(stemWord).join(' ');

const GROUP_OF = new Map();
SYNONYM_GROUPS.forEach((group, i) => group.forEach((term) => GROUP_OF.set(stemPhrase(term), i)));
const variantCache = new Map();

// { own: [Stamm-Phrase], synonyms: [Stamm-Phrase] } für einen Suchbegriff
function variantsOf(term) {
  let v = variantCache.get(term);
  if (v) return v;
  const own = stemPhrase(term);
  const group = GROUP_OF.get(own);
  const synonyms = group === undefined ? [] : SYNONYM_GROUPS[group].map(stemPhrase).filter((p) => p && p !== own);
  v = { own, synonyms };
  if (variantCache.size < 2000) variantCache.set(term, v);
  return v;
}

// 'exact' (Wort oder Wortform), 'synonym' oder null. Treffer nur als ganze Wörter.
export function matchTerm(haystack, term) {
  const { own, synonyms } = variantsOf(term);
  if (!own) return null;
  const text = ` ${stemPhrase(String(haystack ?? '').slice(0, 4000))} `; // lange Beschreibungen werden gekappt
  if (text.includes(` ${own} `)) return 'exact';
  return synonyms.some((s) => text.includes(` ${s} `)) ? 'synonym' : null;
}
