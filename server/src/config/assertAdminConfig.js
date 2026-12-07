// Beim Start prüfen, dass Admin-Zugangsdaten gesetzt sind (Spec 2026-12-07-security-haertung, F4).
// Gibt eine Liste von Warnungen zurück, wirft bei harten Fehlern.
function assertAdminConfig(env = process.env) {
  const user = env.ADMIN_USER;
  const pass = env.ADMIN_PASSWORD;
  if (!user) throw new Error('ADMIN_USER ist nicht gesetzt. Der Server startet nicht ohne Admin-Zugangsdaten (siehe server/.env.example).');
  if (!pass) throw new Error('ADMIN_PASSWORD ist nicht gesetzt. Der Server startet nicht ohne Admin-Zugangsdaten (siehe server/.env.example).');
  if (pass === 'changeme') throw new Error('ADMIN_PASSWORD ist noch der Standardwert "changeme". Bitte ein eigenes Passwort setzen.');
  const warnings = [];
  if (pass.length < 12) warnings.push('ADMIN_PASSWORD hat weniger als 12 Zeichen. Bitte ein längeres Passwort wählen.');
  return warnings;
}

module.exports = { assertAdminConfig };
