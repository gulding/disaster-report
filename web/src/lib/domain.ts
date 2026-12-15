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
  photos: string[] | null;
  created_at: string;
  updated_at?: string | null;
}

export interface StatusHistoryEntry {
  id: string;
  report_id: string;
  old_status: string | null;
  new_status: string;
  old_moderation_status: string | null;
  new_moderation_status: string | null;
  komentar: string | null;
  changed_at: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'rupa',
    name: 'Rupe na cestama',
    icon: '🕳️',
    color: '#E67E22',
    institution: 'Komunalno preduzeće / Direkcija za ceste',
  },
  {
    id: 'pozar',
    name: 'Požar',
    icon: '🔥',
    color: '#E74C3C',
    institution: 'Vatrogasna brigada / MUP',
  },
  {
    id: 'poplava',
    name: 'Poplava',
    icon: '🌊',
    color: '#3498DB',
    institution: 'Civilna zaštita',
  },
  {
    id: 'zemljotres',
    name: 'Zemljotres',
    icon: '🏔️',
    color: '#8B4513',
    institution: 'Civilna zaštita / Seizmološki zavod',
  },
  {
    id: 'kliziste',
    name: 'Klizište',
    icon: '⛰️',
    color: '#795548',
    institution: 'Civilna zaštita / Geološki zavod',
  },
  {
    id: 'infrastruktura',
    name: 'Oštećenje infrastrukture',
    icon: '🏗️',
    color: '#7F8C8D',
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

export function isWithinBiHBounds(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  return latitude >= 42.5 && latitude <= 45.3 && longitude >= 15.7 && longitude <= 19.7;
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
}

export function filterReports(reports: Report[], criteria: ReportFilterCriteria): Report[] {
  const q = criteria.query.trim().toLowerCase();
  return reports.filter((r) => {
    if (criteria.category !== 'all' && r.kategorija !== criteria.category) return false;
    if (criteria.status !== 'all' && r.status !== criteria.status) return false;
    if (criteria.priority !== 'all' && r.prioritet !== criteria.priority) return false;
    if (q) {
      const catName = getCategoryMeta(r.kategorija).name.toLowerCase();
      const hay = `${r.opis} ${catName} ${r.nadlezna_institucija ?? ''}`.toLowerCase();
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
