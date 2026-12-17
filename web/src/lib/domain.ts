export type ReportCategoryId =
  | 'rupa'
  | 'pozar'
  | 'poplava'
  | 'zemljotres'
  | 'kliziste'
  | 'infrastruktura';

export type ReportPriorityId = 'nizak' | 'srednji' | 'visok' | 'kritican';
export type ReportStatus = 'novo' | 'u_obradi' | 'rijeseno';
export type ModerationStatus = 'pending' | 'approved' | 'rejected';
export type UserRole = 'citizen' | 'moderator' | 'admin';

export interface CategoryMeta {
  id: ReportCategoryId;
  name: string;
  icon: string;
  color: string;
  institution: string;
}

export interface Report {
  id: string;
  user_id?: string | null;
  kategorija: ReportCategoryId;
  opis: string;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  prioritet: ReportPriorityId;
  moderation_status?: ModerationStatus;
  moderation_reason?: string | null;
  nadlezna_institucija?: string | null;
  adresa?: string | null;
  opcina?: string | null;
  confirmations_count?: number | null;
  photos: string[] | null;
  created_at: string;
  updated_at?: string | null;
}

export interface StatusHistoryEntry {
  id: string;
  report_id: string;
  old_status: string | null;
  new_status: string;
  old_moderation_status?: string | null;
  new_moderation_status?: string | null;
  komentar: string | null;
  changed_at: string;
}

export interface BannedUser {
  user_id: string;
  reason: string | null;
  banned_by: string | null;
  banned_at: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'rupa',
    name: 'Rupe na cestama',
    icon: '🕳️',
    color: '#EA580C',
    institution: 'Komunalno preduzeće / Direkcija za ceste',
  },
  {
    id: 'pozar',
    name: 'Požar',
    icon: '🔥',
    color: '#E11D48',
    institution: 'Vatrogasna brigada / MUP',
  },
  {
    id: 'poplava',
    name: 'Poplava',
    icon: '🌊',
    color: '#0284C7',
    institution: 'Civilna zaštita',
  },
  {
    id: 'zemljotres',
    name: 'Zemljotres',
    icon: '🏔️',
    color: '#7C3AED',
    institution: 'Civilna zaštita / Seizmološki zavod',
  },
  {
    id: 'kliziste',
    name: 'Klizište',
    icon: '⛰️',
    color: '#B45309',
    institution: 'Civilna zaštita / Geološki zavod',
  },
  {
    id: 'infrastruktura',
    name: 'Oštećenje infrastrukture',
    icon: '🏗️',
    color: '#475569',
    institution: 'Komunalno preduzeće / Općina',
  },
];

export const PRIORITIES: { id: ReportPriorityId; label: string; badgeClass: string }[] = [
  { id: 'nizak', label: 'Nizak', badgeClass: 'badge-ghost' },
  { id: 'srednji', label: 'Srednji', badgeClass: 'badge-info' },
  { id: 'visok', label: 'Visok', badgeClass: 'badge-warning' },
  { id: 'kritican', label: 'Kritičan', badgeClass: 'badge-error' },
];

export const STATUS_LABELS: Record<ReportStatus, { label: string; badgeClass: string }> = {
  novo: { label: 'Novo', badgeClass: 'badge-warning' },
  u_obradi: { label: 'U obradi', badgeClass: 'badge-info' },
  rijeseno: { label: 'Riješeno', badgeClass: 'badge-success' },
};

export const MODERATION_LABELS: Record<ModerationStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Na čekanju', badgeClass: 'badge-warning' },
  approved: { label: 'Odobreno', badgeClass: 'badge-success' },
  rejected: { label: 'Odbijeno', badgeClass: 'badge-error' },
};

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const BIH_CENTER: [number, number] = [43.9159, 17.6791];

export function getCategoryMeta(id: string): CategoryMeta {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

export function formatStatusText(status: string | null): string {
  if (!status) return '—';
  if (status in STATUS_LABELS) {
    return STATUS_LABELS[status as ReportStatus].label;
  }
  return status;
}

export function isWithinBiHBounds(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  return latitude >= 42.5 && latitude <= 45.3 && longitude >= 15.7 && longitude <= 19.7;
}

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

export function validateWebReportForm(input: {
  category: string;
  description: string;
  priority: string;
  location: { latitude: number; longitude: number } | null;
  files: { size: number; type: string }[];
}): string | null {
  if (!CATEGORIES.some((c) => c.id === input.category)) {
    return 'Molimo odaberite kategoriju problema.';
  }
  if (!input.location || !isWithinBiHBounds(input.location.latitude, input.location.longitude)) {
    return 'Lokacija mora biti označena unutar granica Bosne i Hercegovine.';
  }
  const trimmed = input.description.trim();
  if (trimmed.length < 5) {
    return 'Opis problema mora imati najmanje 5 znakova.';
  }
  if (trimmed.length > 2000) {
    return 'Opis problema može imati najviše 2000 znakova.';
  }
  const piiError = detectPiiInText(trimmed);
  if (piiError) {
    return piiError;
  }
  if (!PRIORITIES.some((p) => p.id === input.priority)) {
    return 'Odabrani prioritet nije ispravan.';
  }
  if (input.files.length > MAX_PHOTOS) {
    return `Možete priložiti najviše ${MAX_PHOTOS} fotografije.`;
  }
  for (const file of input.files) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return 'Dozvoljeni su samo JPG, PNG i WebP formati slika.';
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return 'Svaka fotografija može imati najviše 5 MB.';
    }
  }
  return null;
}

export interface ReportFilterCriteria {
  query: string;
  category: ReportCategoryId | 'all';
  status: ReportStatus | 'all';
  priority: ReportPriorityId | 'all';
  municipality?: string | 'all';
}

export function extractMunicipalities(reports: Report[]): string[] {
  const set = new Set<string>();
  for (const r of reports) {
    const m = r.opcina?.trim();
    if (m) set.add(m);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'bs'));
}

export function filterReports(reports: Report[], criteria: ReportFilterCriteria): Report[] {
  const q = criteria.query.trim().toLowerCase();
  const muni = criteria.municipality && criteria.municipality !== 'all' ? criteria.municipality : null;
  return reports.filter((r) => {
    if (criteria.category !== 'all' && r.kategorija !== criteria.category) return false;
    if (criteria.status !== 'all' && r.status !== criteria.status) return false;
    if (criteria.priority !== 'all' && r.prioritet !== criteria.priority) return false;
    if (muni && (r.opcina?.trim() ?? '') !== muni) return false;
    if (q) {
      const catName = getCategoryMeta(r.kategorija).name.toLowerCase();
      const hay = `${r.opis} ${catName} ${r.nadlezna_institucija ?? ''} ${r.adresa ?? ''} ${r.opcina ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeStats(reports: Report[]) {
  const total = reports.length;
  const active = reports.filter((r) => r.status === 'novo').length;
  const inProgress = reports.filter((r) => r.status === 'u_obradi').length;
  const resolved = reports.filter((r) => r.status === 'rijeseno').length;
  const critical = reports.filter((r) => r.prioritet === 'kritican').length;
  const pendingModeration = reports.filter((r) => r.moderation_status === 'pending').length;

  return {
    total,
    active,
    inProgress,
    resolved,
    critical,
    pendingModeration,
    resolvedPct: total > 0 ? Math.round((resolved / total) * 100) : 0,
  };
}
