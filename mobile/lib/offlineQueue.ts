import type { ReportCategoryId, ReportPriorityId } from '../constants/Categories';

export interface QueuedReportDraft {
  id: string;
  category: ReportCategoryId;
  description: string;
  priority: ReportPriorityId;
  location: { latitude: number; longitude: number };
  adresa: string | null;
  opcina: string | null;
  photos: string[];
  createdAt: string;
  lastError?: string | null;
}

export const MAX_OFFLINE_DRAFTS = 10;

export function isLikelyNetworkError(error: unknown): boolean {
  const msg = (
    error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  ).toLowerCase();
  if (!msg) return false;
  // Never misclassify deliberate server/business blocks as offline errors
  if (
    msg.includes('cooldown') ||
    msg.includes('spama') ||
    msg.includes('blokiran') ||
    msg.includes('banned') ||
    msg.includes('jmbg') ||
    msg.includes('telefona') ||
    msg.includes('veličinu') ||
    msg.includes('format')
  ) {
    return false;
  }
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('internet') ||
    msg.includes('offline') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('load failed')
  );
}

export function enqueueOfflineDraft(
  queue: QueuedReportDraft[],
  draft: QueuedReportDraft
): QueuedReportDraft[] {
  const filtered = queue.filter((d) => d.id !== draft.id);
  return [draft, ...filtered].slice(0, MAX_OFFLINE_DRAFTS);
}

export function removeOfflineDraft(
  queue: QueuedReportDraft[],
  id: string
): QueuedReportDraft[] {
  return queue.filter((d) => d.id !== id);
}

export function markDraftSyncError(
  queue: QueuedReportDraft[],
  id: string,
  errorMessage: string
): QueuedReportDraft[] {
  return queue.map((d) => (d.id === id ? { ...d, lastError: errorMessage } : d));
}
