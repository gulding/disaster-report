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
