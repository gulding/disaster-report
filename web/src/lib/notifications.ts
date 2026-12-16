import {
  getCategoryMeta,
  type Report,
  type ReportCategoryId,
  type StatusHistoryEntry,
} from './domain.ts';

export interface ResolvedNotification {
  /** Stable identifier per report resolution event */
  id: string;
  reportId: string;
  kategorija: ReportCategoryId;
  opis: string;
  institution: string;
  resolvedAt: string;
  resolutionNote: string | null;
  isOwnReport: boolean;
}

export const MAX_NOTIFICATIONS = 25;

export function makeResolvedNotificationId(report: Pick<Report, 'id' | 'updated_at' | 'created_at'>): string {
  const version = report.updated_at || report.created_at;
  return `resolved:${report.id}:${version}`;
}

export function buildResolvedNotifications(
  reports: Report[],
  ownReportIds: Set<string>,
  historyByReportId: Map<string, StatusHistoryEntry>,
  limit = MAX_NOTIFICATIONS
): ResolvedNotification[] {
  const deduped = new Map<string, Report>();
  for (const r of reports) {
    if (r.status !== 'rijeseno') continue;
    const existing = deduped.get(r.id);
    if (!existing || (r.updated_at && !existing.updated_at)) {
      deduped.set(r.id, r);
    }
  }

  const items: ResolvedNotification[] = Array.from(deduped.values()).map((report) => {
    const cat = getCategoryMeta(report.kategorija);
    const history = historyByReportId.get(report.id);
    const resolvedAt = history?.changed_at || report.updated_at || report.created_at;
    return {
      id: makeResolvedNotificationId(report),
      reportId: report.id,
      kategorija: report.kategorija,
      opis: report.opis,
      institution: report.nadlezna_institucija || cat.institution,
      resolvedAt,
      resolutionNote: history?.komentar?.trim() || null,
      isOwnReport: ownReportIds.has(report.id),
    };
  });

  items.sort((a, b) => Date.parse(b.resolvedAt) - Date.parse(a.resolvedAt));
  return items.slice(0, limit);
}

export function countUnreadNotifications(
  items: ResolvedNotification[],
  readIds: Set<string>
): number {
  let count = 0;
  for (const item of items) {
    if (!readIds.has(item.id)) count += 1;
  }
  return count;
}

export function findNewlyResolved(
  previousItems: ResolvedNotification[],
  nextItems: ResolvedNotification[],
  readIds: Set<string>
): ResolvedNotification[] {
  const prevIds = new Set(previousItems.map((i) => i.id));
  return nextItems.filter((item) => !prevIds.has(item.id) && !readIds.has(item.id));
}

export function formatBadgeCount(count: number): string {
  if (count <= 0) return '';
  if (count > 99) return '99+';
  return String(count);
}

export function formatRelativeTimeBs(isoDate: string, nowMs = Date.now()): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Upravo sada';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Prije ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Prije ${diffHr} h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Jučer';
  if (diffDays < 7) return `Prije ${diffDays} dana`;
  return new Date(ts).toLocaleDateString('bs-BA');
}
