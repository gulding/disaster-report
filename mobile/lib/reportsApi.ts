import { Platform } from 'react-native';
import type { Session, User } from '@supabase/supabase-js';
import { File as ExpoFile } from 'expo-file-system';
import { API_GATEWAY_URL, supabase } from './supabase';
import {
  getRemainingCooldownMinutes,
  inferImageMime,
  MAX_PHOTO_BYTES,
} from './validation';
import type {
  Report,
  ReportCategoryId,
  ReportPriorityId,
  StatusHistoryEntry,
} from '../constants/Categories';

const PUBLIC_REPORT_COLUMNS_V5 =
  'id, kategorija, opis, latitude, longitude, status, prioritet, nadlezna_institucija, photos, created_at, updated_at, adresa, opcina, confirmations_count';

const PUBLIC_REPORT_COLUMNS =
  'id, kategorija, opis, latitude, longitude, status, prioritet, nadlezna_institucija, photos, created_at, updated_at';

const LEGACY_REPORT_COLUMNS =
  'id, kategorija, opis, latitude, longitude, status, prioritet, photos, created_at';

const OWN_REPORT_COLUMNS_V5 =
  'id, user_id, kategorija, opis, latitude, longitude, status, prioritet, moderation_status, nadlezna_institucija, photos, created_at, updated_at, adresa, opcina, confirmations_count';

const OWN_REPORT_COLUMNS =
  'id, user_id, kategorija, opis, latitude, longitude, status, prioritet, moderation_status, nadlezna_institucija, photos, created_at, updated_at';

function isMissingViewError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('public_reports') || error.message?.includes('public_status_history'))
  );
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    Boolean(
      error.message?.includes('moderation_status') ||
        error.message?.includes('nadlezna_institucija') ||
        error.message?.includes('updated_at') ||
        error.message?.includes('adresa') ||
        error.message?.includes('opcina') ||
        error.message?.includes('confirmations_count')
    )
  );
}

async function readLocalPhotoBytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_PHOTO_BYTES) {
      throw new Error('Fotografija premašuje maksimalnu dozvoljenu veličinu od 5 MB.');
    }
    return buffer;
  }

  const localFile = new ExpoFile(uri);
  if (localFile.exists && localFile.size > MAX_PHOTO_BYTES) {
    throw new Error('Fotografija premašuje maksimalnu dozvoljenu veličinu od 5 MB.');
  }
  const buffer = await localFile.arrayBuffer();
  if (buffer.byteLength > MAX_PHOTO_BYTES) {
    throw new Error('Fotografija premašuje maksimalnu dozvoljenu veličinu od 5 MB.');
  }
  return buffer;
}

export async function fetchPublicReports(): Promise<Report[]> {
  const v5 = await supabase
    .from('public_reports')
    .select(PUBLIC_REPORT_COLUMNS_V5)
    .order('created_at', { ascending: false });

  if (!v5.error) {
    return (v5.data ?? []) as Report[];
  }

  const { data, error } = await supabase
    .from('public_reports')
    .select(PUBLIC_REPORT_COLUMNS)
    .order('created_at', { ascending: false });

  if (!error) {
    return (data ?? []) as Report[];
  }

  if (isMissingViewError(error) || isMissingColumnError(error)) {
    const fallback = await supabase
      .from('reports')
      .select(LEGACY_REPORT_COLUMNS)
      .order('created_at', { ascending: false });
    if (fallback.error) throw fallback.error;
    return (fallback.data ?? []) as Report[];
  }

  throw error;
}

export async function fetchUserReports(userId: string): Promise<Report[]> {
  const v5 = await supabase
    .from('reports')
    .select(OWN_REPORT_COLUMNS_V5)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (!v5.error) {
    return (v5.data ?? []) as Report[];
  }

  const { data, error } = await supabase
    .from('reports')
    .select(OWN_REPORT_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (!error) {
    return (data ?? []) as Report[];
  }

  if (isMissingColumnError(error)) {
    const fallback = await supabase
      .from('reports')
      .select(LEGACY_REPORT_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (fallback.error) throw fallback.error;
    return (fallback.data ?? []) as Report[];
  }

  throw error;
}

export async function fetchReportById(id: string): Promise<Report | null> {
  const ownV5 = await supabase
    .from('reports')
    .select(OWN_REPORT_COLUMNS_V5)
    .eq('id', id)
    .maybeSingle();

  if (!ownV5.error && ownV5.data) {
    return ownV5.data as Report;
  }

  const ownAttempt = await supabase
    .from('reports')
    .select(OWN_REPORT_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (!ownAttempt.error && ownAttempt.data) {
    return ownAttempt.data as Report;
  }

  if (ownAttempt.error && isMissingColumnError(ownAttempt.error)) {
    const legacy = await supabase
      .from('reports')
      .select(LEGACY_REPORT_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (!legacy.error && legacy.data) {
      return legacy.data as Report;
    }
  }

  const pubV5 = await supabase
    .from('public_reports')
    .select(PUBLIC_REPORT_COLUMNS_V5)
    .eq('id', id)
    .maybeSingle();

  if (!pubV5.error && pubV5.data) {
    return pubV5.data as Report;
  }

  const publicAttempt = await supabase
    .from('public_reports')
    .select(PUBLIC_REPORT_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (!publicAttempt.error && publicAttempt.data) {
    return publicAttempt.data as Report;
  }

  return null;
}

export async function hasUserConfirmedReport(reportId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('report_confirmations')
    .select('report_id')
    .eq('report_id', reportId)
    .eq('user_id', userId)
    .maybeSingle();

  return !error && Boolean(data);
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
      throw new Error('Uklanjanje potvrde nije uspjelo.');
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
      'Potvrđivanje prijava zahtijeva da je u Supabase primijenjena migracija 005.'
    );
  }
  return { confirmed: true, delta: 1 };
}

export async function fetchReportHistory(reportId: string): Promise<StatusHistoryEntry[]> {
  const publicRes = await supabase
    .from('public_status_history')
    .select('id, report_id, old_status, new_status, komentar, changed_at')
    .eq('report_id', reportId)
    .order('changed_at', { ascending: false });

  if (!publicRes.error) {
    return (publicRes.data ?? []) as StatusHistoryEntry[];
  }

  // Fallback for own/moderator reports or before migration 004 is applied
  const directRes = await supabase
    .from('status_history')
    .select('id, report_id, old_status, new_status, komentar, changed_at')
    .eq('report_id', reportId)
    .order('changed_at', { ascending: false });

  if (!directRes.error) {
    return (directRes.data ?? []) as StatusHistoryEntry[];
  }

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
    .select(PUBLIC_REPORT_COLUMNS)
    .eq('status', 'rijeseno')
    .order('updated_at', { ascending: false })
    .limit(25);

  if (!pubRes.error) {
    publicResolved = (pubRes.data ?? []) as Report[];
  } else {
    const fallback = await supabase
      .from('reports')
      .select(LEGACY_REPORT_COLUMNS)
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
      .select(OWN_REPORT_COLUMNS)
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
        .select(LEGACY_REPORT_COLUMNS)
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

export interface SubmitReportParams {
  user: User;
  session: Session | null;
  category: ReportCategoryId;
  description: string;
  priority: ReportPriorityId;
  location: { latitude: number; longitude: number };
  adresa?: string | null;
  opcina?: string | null;
  photos: string[];
}

export async function submitReport(
  params: SubmitReportParams
): Promise<{ moderationStatus?: string }> {
  if (API_GATEWAY_URL && params.session?.access_token) {
    return submitViaRustGateway(params);
  }
  return submitViaSupabaseDirect(params);
}

async function submitViaRustGateway(
  params: SubmitReportParams
): Promise<{ moderationStatus?: string }> {
  const form = new FormData();
  form.append('kategorija', params.category);
  form.append('opis', params.description.trim());
  form.append('prioritet', params.priority);
  form.append('latitude', String(params.location.latitude));
  form.append('longitude', String(params.location.longitude));

  for (let i = 0; i < params.photos.length; i++) {
    const uri = params.photos[i];
    if (Platform.OS !== 'web') {
      const localFile = new ExpoFile(uri);
      if (localFile.exists && localFile.size > MAX_PHOTO_BYTES) {
        throw new Error('Fotografija premašuje maksimalnu dozvoljenu veličinu od 5 MB.');
      }
    }
    const { ext, contentType } = inferImageMime(uri);
    form.append('photos', {
      uri,
      name: `photo-${i + 1}.${ext}`,
      type: contentType,
    } as unknown as Blob);
  }

  const response = await fetch(`${API_GATEWAY_URL}/v1/reports`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.session!.access_token}`,
    },
    body: form,
  });

  if (!response.ok) {
    let serverMessage = 'Došlo je do greške prilikom slanja prijave.';
    try {
      const payload = await response.json();
      if (payload?.error) serverMessage = payload.error;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(serverMessage);
  }

  const payload = await response.json();
  return { moderationStatus: payload?.moderation_status };
}

async function submitViaSupabaseDirect(
  params: SubmitReportParams
): Promise<{ moderationStatus?: string }> {
  // 1. Client-side cooldown pre-check (also enforced server-side via PostgreSQL trigger)
  const { data: recentReports, error: checkError } = await supabase
    .from('reports')
    .select('created_at')
    .eq('user_id', params.user.id)
    .order('created_at', { ascending: false })
    .limit(1);

  if (!checkError && recentReports && recentReports.length > 0) {
    const remaining = getRemainingCooldownMinutes(recentReports[0].created_at);
    if (remaining > 0) {
      throw new Error(
        `Zaštita od spama. Molimo sačekajte ${remaining} min. prije nove prijave.`
      );
    }
  }

  // 2. Validate & upload photos using modern Expo SDK 58 File API
  const uploadedPaths: string[] = [];
  try {
    for (const uri of params.photos) {
      const buffer = await readLocalPhotoBytes(uri);
      const { ext, contentType } = inferImageMime(uri);
      const randomPart = Math.random().toString(36).slice(2, 10);
      const filePath = `${params.user.id}/${Date.now()}-${randomPart}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('report-photos')
        .upload(filePath, buffer, { contentType, upsert: false });

      if (uploadError) {
        console.error('Storage upload error:', uploadError);
        throw new Error(
          'Greška pri slanju fotografije. Provjerite veličinu i format slike (JPG/PNG/WebP do 5 MB).'
        );
      }

      uploadedPaths.push(filePath);
    }

    // 3. Insert report into database (with graceful fallback before migration 005)
    const basePayload = {
      user_id: params.user.id,
      kategorija: params.category,
      opis: params.description.trim(),
      latitude: params.location.latitude,
      longitude: params.location.longitude,
      prioritet: params.priority,
      photos: uploadedPaths,
    };

    let { error: insertError } = await supabase
      .from('reports')
      .insert({
        ...basePayload,
        ...(params.adresa ? { adresa: params.adresa.trim().slice(0, 200) } : {}),
        ...(params.opcina ? { opcina: params.opcina.trim().slice(0, 100) } : {}),
      })
      .select('id')
      .single();

    if (insertError && isMissingColumnError(insertError)) {
      const retry = await supabase
        .from('reports')
        .insert(basePayload)
        .select('id')
        .single();
      insertError = retry.error;
    }

    if (insertError) {
      if (insertError.message?.includes('USER_BANNED')) {
        throw new Error('Vaš račun je blokiran zbog kršenja pravila korištenja.');
      }
      if (insertError.message?.includes('COOLDOWN_ACTIVE')) {
        throw new Error('Zaštita od spama. Molimo sačekajte 5 minuta između prijava.');
      }
      throw insertError;
    }

    const isPendingAnonPhoto = Boolean(params.user.is_anonymous && uploadedPaths.length > 0);
    return { moderationStatus: isPendingAnonPhoto ? 'pending' : 'approved' };
  } catch (err) {
    if (uploadedPaths.length > 0) {
      await supabase.storage.from('report-photos').remove(uploadedPaths).catch(() => {});
    }
    throw err;
  }
}
