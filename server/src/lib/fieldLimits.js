// Längenobergrenzen für öffentliche Einreichungen (Spec 2026-12-07-security-haertung, F2).
const EVENT_LIMITS = { title: 200, description: 5000, location: 200, url: 2000, submitter_name: 100 };
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 40;

// Gibt eine Liste verständlicher Fehler zurück (leer = in Ordnung)
function checkEventFields(body) {
  const errors = [];
  for (const [field, max] of Object.entries(EVENT_LIMITS)) {
    const v = body[field];
    if (v !== undefined && v !== null && typeof v !== 'string') errors.push(`${field} muss Text sein`);
    else if (typeof v === 'string' && v.length > max) errors.push(`${field} ist zu lang (höchstens ${max} Zeichen)`);
  }
  const tags = body.tags;
  if (tags !== undefined && tags !== null) {
    const list = Array.isArray(tags) ? tags : null;
    if (!list) errors.push('tags muss eine Liste sein');
    else if (list.length > MAX_TAGS) errors.push(`tags: höchstens ${MAX_TAGS} Schlagwörter`);
    else if (list.some((t) => typeof t !== 'string' || t.length > MAX_TAG_LENGTH)) {
      errors.push(`tags: jedes Schlagwort höchstens ${MAX_TAG_LENGTH} Zeichen`);
    }
  }
  return errors;
}

module.exports = { checkEventFields, EVENT_LIMITS, MAX_TAGS, MAX_TAG_LENGTH };
