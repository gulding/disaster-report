import {
  CATEGORIES,
  formatStatusText,
  getCategoryMeta,
  MODERATION_LABELS,
  PRIORITIES,
  type Report,
} from './domain.ts';

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value).replace(/\r?\n/g, ' ');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab)
  if (/^[=+\-@\t]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildReportsCsv(reports: Report[]): string {
  const headers = [
    'ID',
    'Kategorija',
    'Status',
    'Moderacija',
    'Prioritet',
    'Potvrde',
    'Općina',
    'Adresa',
    'Opis',
    'Nadležna institucija',
    'Latitude',
    'Longitude',
    'Kreirano',
    'Ažurirano',
  ];

  const rows = reports.map((r) => {
    const cat = getCategoryMeta(r.kategorija);
    const mod = MODERATION_LABELS[r.moderation_status ?? 'approved']?.label ?? 'Odobreno';
    const prio = PRIORITIES.find((p) => p.id === r.prioritet)?.label ?? r.prioritet;
    return [
      r.id,
      cat.name,
      formatStatusText(r.status),
      mod,
      prio,
      r.confirmations_count ?? 0,
      r.opcina ?? '',
      r.adresa ?? '',
      r.opis,
      r.nadlezna_institucija ?? cat.institution,
      r.latitude.toFixed(6),
      r.longitude.toFixed(6),
      r.created_at,
      r.updated_at ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // UTF-8 BOM ensures Excel opens Bosnian diacritics (č, ć, ž, š, đ) cleanly
  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export interface CategoryBreakdown {
  id: string;
  name: string;
  color: string;
  total: number;
  resolved: number;
  pct: number;
}

export interface AdminAnalytics {
  avgResolutionHours: number | null;
  totalConfirmations: number;
  byCategory: CategoryBreakdown[];
  byMunicipality: { name: string; count: number }[];
}

export function computeAdminAnalytics(reports: Report[]): AdminAnalytics {
  let resolutionSumMs = 0;
  let resolutionCount = 0;
  let totalConfirmations = 0;

  const catTotals = new Map<string, { total: number; resolved: number }>();
  const muniTotals = new Map<string, number>();

  for (const r of reports) {
    totalConfirmations += Math.max(0, r.confirmations_count ?? 0);

    const c = catTotals.get(r.kategorija) ?? { total: 0, resolved: 0 };
    c.total += 1;
    if (r.status === 'rijeseno') {
      c.resolved += 1;
      if (r.updated_at) {
        const diff = Date.parse(r.updated_at) - Date.parse(r.created_at);
        if (Number.isFinite(diff) && diff > 0) {
          resolutionSumMs += diff;
          resolutionCount += 1;
        }
      }
    }
    catTotals.set(r.kategorija, c);

    const muni = r.opcina?.trim();
    if (muni) {
      muniTotals.set(muni, (muniTotals.get(muni) ?? 0) + 1);
    }
  }

  const maxCat = Math.max(1, ...Array.from(catTotals.values()).map((v) => v.total));
  const byCategory: CategoryBreakdown[] = CATEGORIES.map((cat) => {
    const entry = catTotals.get(cat.id) ?? { total: 0, resolved: 0 };
    return {
      id: cat.id,
      name: cat.name,
      color: cat.color,
      total: entry.total,
      resolved: entry.resolved,
      pct: Math.round((entry.total / maxCat) * 100),
    };
  }).sort((a, b) => b.total - a.total);

  const byMunicipality = Array.from(muniTotals.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    avgResolutionHours:
      resolutionCount > 0 ? Math.round((resolutionSumMs / resolutionCount / 3_600_000) * 10) / 10 : null,
    totalConfirmations,
    byCategory,
    byMunicipality,
  };
}

export function formatResolutionDurationBs(hours: number | null): string {
  if (hours === null) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 24) return `${hours.toFixed(1)} h`;
  const days = hours / 24;
  return `${days.toFixed(1)} dana`;
}
