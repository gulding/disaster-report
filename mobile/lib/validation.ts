export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const MIN_DESCRIPTION_LENGTH = 5;
export const MAX_DESCRIPTION_LENGTH = 2000;
export const COOLDOWN_MINUTES = 5;
export const MIN_PASSWORD_LENGTH = 8;

export const VALID_CATEGORIES = new Set([
  'rupa',
  'pozar',
  'poplava',
  'zemljotres',
  'kliziste',
  'infrastruktura',
]);

export const VALID_PRIORITIES = new Set(['nizak', 'srednji', 'visok', 'kritican']);

export const BIH_BOUNDS = {
  minLat: 42.5,
  maxLat: 45.3,
  minLng: 15.7,
  maxLng: 19.7,
} as const;

export function isWithinBiHBounds(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  return (
    latitude >= BIH_BOUNDS.minLat &&
    latitude <= BIH_BOUNDS.maxLat &&
    longitude >= BIH_BOUNDS.minLng &&
    longitude <= BIH_BOUNDS.maxLng
  );
}

/**
 * Validates a 13-digit Bosnia & Herzegovina JMBG (DDMMYYYRRBBBK) using calendar range
 * checks and the official Modulo-11 checksum so ordinary long numbers do not false-positive.
 */
export function isValidJmbg(digits: string): boolean {
  if (!/^\d{13}$/.test(digits)) return false;

  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  if (day < 1 || day > 31 || month < 1 || month > 12) return false;
  if ((month === 4 || month === 6 || month === 9 || month === 11) && day > 30) return false;
  if (month === 2 && day > 29) return false;

  const d = Array.from(digits, Number);
  const sum =
    7 * (d[0] + d[6]) +
    6 * (d[1] + d[7]) +
    5 * (d[2] + d[8]) +
    4 * (d[3] + d[9]) +
    3 * (d[4] + d[10]) +
    2 * (d[5] + d[11]);

  const rem = 11 - (sum % 11);
  const expected = rem >= 10 ? 0 : rem;
  return d[12] === expected;
}

const BIH_PHONE_REGEX =
  /(?:(?:\+|00)387[\s./-]?|(?<!\d)0)(?:6[0-7]|3[0-9]|49|5[0-9])[\s./-]?\d{3}[\s./-]?\d{3,4}(?!\d)/;

/**
 * Checks public report descriptions for accidental personal data (JMBG or BiH phone numbers).
 * Returns a localized Bosnian error message if PII is found, otherwise null.
 */
export function detectPiiInText(text: string): string | null {
  const candidates = text.match(/(?<!\d)\d{13}(?!\d)/g) ?? [];
  for (const candidate of candidates) {
    if (isValidJmbg(candidate)) {
      return 'Radi zaštite vaše privatnosti, opis ne smije sadržavati JMBG broj.';
    }
  }
  if (BIH_PHONE_REGEX.test(text)) {
    return 'Radi zaštite vaše privatnosti, opis ne smije sadržavati broj telefona.';
  }
  return null;
}

export interface ReportValidationInput {
  category: string | null;
  description: string;
  priority: string;
  location: { latitude: number; longitude: number } | null;
  photoCount: number;
}

export function validateReportInput(input: ReportValidationInput): string | null {
  if (!input.category || !VALID_CATEGORIES.has(input.category)) {
    return 'Molimo odaberite valjanu kategoriju problema.';
  }
  if (!input.location) {
    return 'Molimo potvrdite lokaciju.';
  }
  if (!isWithinBiHBounds(input.location.latitude, input.location.longitude)) {
    return 'Lokacija mora biti unutar Bosne i Hercegovine.';
  }
  const trimmed = input.description.trim();
  if (trimmed.length < MIN_DESCRIPTION_LENGTH) {
    return `Opis problema mora imati najmanje ${MIN_DESCRIPTION_LENGTH} znakova.`;
  }
  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    return `Opis problema može imati najviše ${MAX_DESCRIPTION_LENGTH} znakova.`;
  }
  const piiError = detectPiiInText(trimmed);
  if (piiError) {
    return piiError;
  }
  if (!VALID_PRIORITIES.has(input.priority)) {
    return 'Odabrani prioritet nije ispravan.';
  }
  if (input.photoCount > MAX_PHOTOS) {
    return `Možete dodati maksimalno ${MAX_PHOTOS} fotografije.`;
  }
  return null;
}

export function getRemainingCooldownMinutes(
  lastReportIso: string | null | undefined,
  nowMs: number = Date.now(),
  cooldownMinutes: number = COOLDOWN_MINUTES
): number {
  if (!lastReportIso) return 0;
  const lastMs = new Date(lastReportIso).getTime();
  if (!Number.isFinite(lastMs)) return 0;
  const elapsedMinutes = (nowMs - lastMs) / 60000;
  if (elapsedMinutes < 0 || elapsedMinutes >= cooldownMinutes) {
    return 0;
  }
  return Math.ceil(cooldownMinutes - elapsedMinutes);
}

export function inferImageMime(uri: string): {
  ext: 'jpg' | 'png' | 'webp';
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
} {
  const cleanUri = uri.split('?')[0].split('#')[0];
  const rawExt = cleanUri.split('.').pop()?.toLowerCase() ?? 'jpg';
  if (rawExt === 'png') {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (rawExt === 'webp') {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  return { ext: 'jpg', contentType: 'image/jpeg' };
}

export function validateCredentials(
  email: string,
  password: string,
  requireStrongPassword = false
): string | null {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    return 'Molimo unesite email i lozinku.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return 'Molimo unesite ispravnu email adresu.';
  }
  if (requireStrongPassword && password.length < MIN_PASSWORD_LENGTH) {
    return `Lozinka mora imati najmanje ${MIN_PASSWORD_LENGTH} znakova.`;
  }
  return null;
}
