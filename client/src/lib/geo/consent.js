// Einwilligung zum Laden der OpenStreetMap-Karte. Gespeichert wird nur auf ausdrücklichen
// Wunsch ("Wahl merken"); ohne Speicher gilt die Einwilligung bis zum Neuladen.
export const CONSENT_KEY = 'karte-einwilligung';

const defaultStorage = () => (typeof localStorage === 'undefined' ? null : localStorage);

export function hasStoredConsent(storage = defaultStorage()) {
  try {
    return storage?.getItem(CONSENT_KEY) === 'ja';
  } catch {
    return false;
  }
}

export function storeConsent(storage = defaultStorage()) {
  try {
    storage?.setItem(CONSENT_KEY, 'ja');
  } catch {
    // Speicher gesperrt: Einwilligung gilt dann nur für diesen Besuch
  }
}

export function revokeConsent(storage = defaultStorage()) {
  try {
    storage?.removeItem(CONSENT_KEY);
  } catch {
    // nichts zu löschen
  }
}
