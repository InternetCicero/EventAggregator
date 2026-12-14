// Freitext der Nutzer darf keine Kontaktdaten oder Links enthalten (wie beim CV-Import im Client).
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const URL_LIKE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|de|org|net|io|eu|me|ly|co)\b)/i;
const PHONE = /(?:\+|00)?\d[\d\s()./-]{6,}\d/;

const hasContactData = (text) => EMAIL.test(text) || URL_LIKE.test(text) || PHONE.test(text);

// Bereinigt Freitext: Steuer-/Formatzeichen raus, Leerraum zusammen, nach Zeichen gekürzt
function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  const clean = value.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (/\s/.test(c) ? ' ' : '')).replace(/\s+/g, ' ').trim();
  return Array.from(clean).slice(0, max).join('');
}

module.exports = { hasContactData, cleanText };
