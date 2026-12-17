import type { Session, User } from '@supabase/supabase-js';
import { API_GATEWAY_URL, supabase } from './supabase';
import type {
  BannedUser,
  ModerationStatus,
  Report,
  ReportCategoryId,
  ReportPriorityId,
  ReportStatus,
  StatusHistoryEntry,
  UserRole,
} from './domain';

const PUBLIC_COLS_V5 =
  'id, kategorija, opis, latitude, longitude, status, prioritet, photos, nadlezna_institucija, created_at, updated_at, adresa, opcina, confirmations_count';
const PUBLIC_COLS =
  'id, kategorija, opis, latitude, longitude, status, prioritet, photos, nadlezna_institucija, created_at, updated_at';
const FALLBACK_PUBLIC_COLS =
  'id, kategorija, opis, latitude, longitude, status, prioritet, photos, created_at';

export const REPORTS_UPDATED_EVENT = 'bih:reports-updated';

export function notifyReportsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REPORTS_UPDATED_EVENT));
  }
}

export async function fetchPublicReports(): Promise<Report[]> {
  const v5 = await supabase
    .from('public_reports')
    .select(PUBLIC_COLS_V5)
    .order('created_at', { ascending: false });

  if (!v5.error) return (v5.data ?? []) as Report[];

  const { data, error } = await supabase
    .from('public_reports')
    .select(PUBLIC_COLS)
    .order('created_at', { ascending: false });

  if (!error) return (data ?? []) as Report[];

  const fallback = await supabase
    .from('reports')
    .select(FALLBACK_PUBLIC_COLS)
    .order('created_at', { ascending: false });
  if (fallback.error) throw fallback.error;
  return (fallback.data ?? []) as Report[];
}

export async function fetchUserConfirmedReportIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('report_confirmations')
    .select('report_id')
    .eq('user_id', userId);

  if (error || !data) return new Set();
  return new Set((data as { report_id: string }[]).map((row) => row.report_id));
}

export async function toggleReportConfirmation(
  reportId: string,
  userId: string,
  currentlyConfirmed: boolean
): Promise<{ confirmed: boolean; delta: 1 | -1 }> {
  if (currentlyConfirmed) {
    const { error } = await supabase
      .from('report_confirmations')
      .delete()
      .eq('report_id', reportId)
      .eq('user_id', userId);
    if (error) {
      throw new Error('Uklanjanje potvrde nije uspjelo. Provjerite da li je migracija 005 primijenjena.');
    }
    return { confirmed: false, delta: -1 };
  }

  const { error } = await supabase
    .from('report_confirmations')
    .insert({ report_id: reportId, user_id: userId });

  if (error) {
    if (error.code === '23505') {
      return { confirmed: true, delta: 1 };
    }
    throw new Error(
      'Potvrđivanje prijave nije dostupno dok se u Supabase ne primijeni migracija 005.'
    );
  }
  return { confirmed: true, delta: 1 };
}

export async function fetchPublicStatusHistory(reportId: string): Promise<StatusHistoryEntry[]> {
  const pub = await supabase
    .from('public_status_history')
    .select('id, report_id, old_status, new_status, komentar, changed_at')
    .eq('report_id', reportId)
    .order('changed_at', { ascending: false });

  if (!pub.error) return (pub.data ?? []) as StatusHistoryEntry[];

  const direct = await supabase
    .from('status_history')
    .select('id, report_id, old_status, new_status, komentar, changed_at')
    .eq('report_id', reportId)
    .order('changed_at', { ascending: false });

  if (!direct.error) return (direct.data ?? []) as StatusHistoryEntry[];
  return [];
}

export async function fetchResolvedNotificationData(userId: string | null): Promise<{
  reports: Report[];
  ownReportIds: Set<string>;
  historyByReportId: Map<string, StatusHistoryEntry>;
}> {
  let publicResolved: Report[] = [];
  const pubRes = await supabase
    .from('public_reports')
    .select(PUBLIC_COLS)
    .eq('status', 'rijeseno')
    .order('updated_at', { ascending: false })
    .limit(25);

  if (!pubRes.error) {
    publicResolved = (pubRes.data ?? []) as Report[];
  } else {
    const fallback = await supabase
      .from('reports')
      .select(FALLBACK_PUBLIC_COLS)
      .eq('status', 'rijeseno')
      .order('created_at', { ascending: false })
      .limit(25);
    if (!fallback.error) {
      publicResolved = (fallback.data ?? []) as Report[];
    }
  }

  const ownReportIds = new Set<string>();
  const mergedReports: Report[] = [...publicResolved];

  if (userId) {
    const ownRes = await supabase
      .from('reports')
      .select(PUBLIC_COLS)
      .eq('user_id', userId)
      .eq('status', 'rijeseno')
      .order('updated_at', { ascending: false })
      .limit(25);

    if (!ownRes.error && ownRes.data) {
      for (const r of ownRes.data as Report[]) {
        ownReportIds.add(r.id);
        mergedReports.push(r);
      }
    } else if (ownRes.error) {
      const ownFallback = await supabase
        .from('reports')
        .select(FALLBACK_PUBLIC_COLS)
        .eq('user_id', userId)
        .eq('status', 'rijeseno')
        .order('created_at', { ascending: false })
        .limit(25);
      if (!ownFallback.error && ownFallback.data) {
        for (const r of ownFallback.data as Report[]) {
          ownReportIds.add(r.id);
          mergedReports.push(r);
        }
      }
    }
  }

  const uniqueIds = Array.from(new Set(mergedReports.map((r) => r.id)));
  const historyByReportId = new Map<string, StatusHistoryEntry>();

  if (uniqueIds.length > 0) {
    const histRes = await supabase
      .from('public_status_history')
      .select('id, report_id, old_status, new_status, komentar, changed_at')
      .in('report_id', uniqueIds)
      .eq('new_status', 'rijeseno')
      .order('changed_at', { ascending: false });

    const rows = !histRes.error ? ((histRes.data ?? []) as StatusHistoryEntry[]) : [];
    for (const entry of rows) {
      if (!historyByReportId.has(entry.report_id)) {
        historyByReportId.set(entry.report_id, entry);
      }
    }
  }

  return { reports: mergedReports, ownReportIds, historyByReportId };
}

export async function fetchAllReportsForModeration(): Promise<Report[]> {
  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as Report[];
}

export async function fetchCurrentUserRole(userId: string): Promise<UserRole> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data?.role) return 'citizen';
  if (data.role === 'admin' || data.role === 'moderator') return data.role;
  return 'citizen';
}

export async function fetchStatusHistory(reportId: string): Promise<StatusHistoryEntry[]> {
  const { data, error } = await supabase
    .from('status_history')
    .select('*')
    .eq('report_id', reportId)
    .order('changed_at', { ascending: false });

  if (error) return [];
  return (data ?? []) as StatusHistoryEntry[];
}

export async function updateReportModeration(
  reportId: string,
  patch: {
    status: ReportStatus;
    moderation_status: ModerationStatus;
    moderation_reason: string | null;
  }
): Promise<Report> {
  const { data, error } = await supabase
    .from('reports')
    .update({
      status: patch.status,
      moderation_status: patch.moderation_status,
      moderation_reason: patch.moderation_reason?.trim() || null,
    })
    .eq('id', reportId)
    .select('*')
    .single();

  if (error) throw error;
  notifyReportsUpdated();
  return data as Report;
}

export async function deleteSpamReport(report: Report): Promise<void> {
  if (report.photos && report.photos.length > 0) {
    await supabase.storage.from('report-photos').remove(report.photos).catch(() => {});
  }
  const { error } = await supabase.from('reports').delete().eq('id', report.id);
  if (error) throw error;
}

export async function fetchBannedUsers(): Promise<BannedUser[]> {
  const { data, error } = await supabase
    .from('banned_users')
    .select('*')
    .order('banned_at', { ascending: false });

  if (error) return [];
  return (data ?? []) as BannedUser[];
}

export async function banUser(
  userId: string,
  reason: string,
  bannedBy: string
): Promise<BannedUser> {
  const { data, error } = await supabase
    .from('banned_users')
    .insert({
      user_id: userId,
      reason: reason.trim() || 'Spam / zloupotreba',
      banned_by: bannedBy,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as BannedUser;
}

export async function unbanUser(userId: string): Promise<void> {
  const { error } = await supabase.from('banned_users').delete().eq('user_id', userId);
  if (error) throw error;
}

export async function submitWebReport(params: {
  user: User;
  session: Session | null;
  category: ReportCategoryId;
  description: string;
  priority: ReportPriorityId;
  location: { latitude: number; longitude: number };
  adresa?: string | null;
  opcina?: string | null;
  files: File[];
}): Promise<{ moderationStatus: string }> {
  if (API_GATEWAY_URL && params.session?.access_token) {
    const form = new FormData();
    form.append('kategorija', params.category);
    form.append('opis', params.description.trim());
    form.append('prioritet', params.priority);
    form.append('latitude', String(params.location.latitude));
    form.append('longitude', String(params.location.longitude));
    for (const file of params.files) {
      form.append('photos', file, file.name);
    }

    const res = await fetch(`${API_GATEWAY_URL}/v1/reports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${params.session.access_token}` },
      body: form,
    });
    if (!res.ok) {
      let msg = 'Greška pri slanju prijave.';
      try {
        const body = await res.json();
        if (body?.error) msg = body.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const payload = await res.json();
    return { moderationStatus: payload?.moderation_status ?? 'approved' };
  }

  const uploadedPaths: string[] = [];
  try {
    for (const file of params.files) {
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${params.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('report-photos')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        throw new Error(
          'Greška pri slanju fotografije. Provjerite format (JPG/PNG/WebP) i veličinu (max 5 MB).'
        );
      }
      uploadedPaths.push(path);
    }

    const baseInsert = {
      user_id: params.user.id,
      kategorija: params.category,
      opis: params.description.trim(),
      latitude: params.location.latitude,
      longitude: params.location.longitude,
      prioritet: params.priority,
      photos: uploadedPaths,
    };

    let { error: insertError } = await supabase.from('reports').insert({
      ...baseInsert,
      ...(params.adresa ? { adresa: params.adresa.trim().slice(0, 200) } : {}),
      ...(params.opcina ? { opcina: params.opcina.trim().slice(0, 100) } : {}),
    });

    // Seamless fallback if migration 005 has not been applied yet
    if (
      insertError &&
      (insertError.code === '42703' ||
        insertError.message?.includes('adresa') ||
        insertError.message?.includes('opcina'))
    ) {
      const retry = await supabase.from('reports').insert(baseInsert);
      insertError = retry.error;
    }

    if (insertError) {
      if (insertError.message?.includes('USER_BANNED')) {
        throw new Error('Vaš račun je blokiran zbog kršenja pravila korištenja.');
      }
      if (insertError.message?.includes('COOLDOWN_ACTIVE')) {
        throw new Error('Zaštita od spama: sačekajte 5 minuta prije nove prijave.');
      }
      throw insertError;
    }

    return {
      moderationStatus:
        params.user.is_anonymous && uploadedPaths.length > 0 ? 'pending' : 'approved',
    };
  } catch (err) {
    if (uploadedPaths.length > 0) {
      await supabase.storage.from('report-photos').remove(uploadedPaths).catch(() => {});
    }
    throw err;
  }
}
