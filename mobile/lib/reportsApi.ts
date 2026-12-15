import type { Session, User } from '@supabase/supabase-js';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { API_GATEWAY_URL, supabase } from './supabase';
import {
  getRemainingCooldownMinutes,
  inferImageMime,
  MAX_PHOTO_BYTES,
} from './validation';
import type { Report, ReportCategoryId, ReportPriorityId } from '../constants/Categories';

const PUBLIC_REPORT_COLUMNS =
  'id, kategorija, opis, latitude, longitude, status, prioritet, photos, created_at';

const OWN_REPORT_COLUMNS =
  'id, user_id, kategorija, opis, latitude, longitude, status, prioritet, moderation_status, photos, created_at';

function isMissingViewError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('public_reports'))
  );
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '42703' || Boolean(error.message?.includes('moderation_status'));
}

export async function fetchPublicReports(): Promise<Report[]> {
  const { data, error } = await supabase
    .from('public_reports')
    .select(PUBLIC_REPORT_COLUMNS)
    .order('created_at', { ascending: false });

  if (!error) {
    return (data ?? []) as Report[];
  }

  if (isMissingViewError(error)) {
    const fallback = await supabase
      .from('reports')
      .select(PUBLIC_REPORT_COLUMNS)
      .order('created_at', { ascending: false });
    if (fallback.error) throw fallback.error;
    return (fallback.data ?? []) as Report[];
  }

  throw error;
}

export async function fetchUserReports(userId: string): Promise<Report[]> {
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
      .select(PUBLIC_REPORT_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (fallback.error) throw fallback.error;
    return (fallback.data ?? []) as Report[];
  }

  throw error;
}

export async function fetchReportById(id: string): Promise<Report | null> {
  // Prefer own/full record if visible under RLS (allows viewing own pending reports)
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
      .select(PUBLIC_REPORT_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (!legacy.error && legacy.data) {
      return legacy.data as Report;
    }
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

export interface SubmitReportParams {
  user: User;
  session: Session | null;
  category: ReportCategoryId;
  description: string;
  priority: ReportPriorityId;
  location: { latitude: number; longitude: number };
  photos: string[];
}

export async function submitReport(params: SubmitReportParams): Promise<{ moderationStatus?: string }> {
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
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && 'size' in info && typeof info.size === 'number' && info.size > MAX_PHOTO_BYTES) {
      throw new Error('Fotografija premašuje maksimalnu dozvoljenu veličinu od 5 MB.');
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

  // 2. Validate & upload photos under user-scoped folder: <user_id>/<filename>
  const uploadedPaths: string[] = [];
  try {
    for (const uri of params.photos) {
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists && 'size' in info && typeof info.size === 'number' && info.size > MAX_PHOTO_BYTES) {
        throw new Error('Fotografija premašuje maksimalnu dozvoljenu veličinu od 5 MB.');
      }

      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const { ext, contentType } = inferImageMime(uri);
      const randomPart = Math.random().toString(36).slice(2, 10);
      const filePath = `${params.user.id}/${Date.now()}-${randomPart}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('report-photos')
        .upload(filePath, decode(base64), { contentType, upsert: false });

      if (uploadError) {
        console.error('Storage upload error:', uploadError);
        throw new Error(
          'Greška pri slanju fotografije. Provjerite veličinu i format slike (JPG/PNG/WebP do 5 MB).'
        );
      }

      uploadedPaths.push(filePath);
    }

    // 3. Insert report into database
    const { data, error: insertError } = await supabase
      .from('reports')
      .insert({
        user_id: params.user.id,
        kategorija: params.category,
        opis: params.description.trim(),
        latitude: params.location.latitude,
        longitude: params.location.longitude,
        prioritet: params.priority,
        photos: uploadedPaths,
      })
      .select('id')
      .single();

    if (insertError) {
      if (insertError.message?.includes('COOLDOWN_ACTIVE')) {
        throw new Error('Zaštita od spama. Molimo sačekajte 5 minuta između prijava.');
      }
      throw insertError;
    }

    void data;
    const isPendingAnonPhoto = Boolean(params.user.is_anonymous && uploadedPaths.length > 0);
    return { moderationStatus: isPendingAnonPhoto ? 'pending' : 'approved' };
  } catch (err) {
    // Roll back uploaded photos so failed DB inserts never leave orphaned storage files
    if (uploadedPaths.length > 0) {
      await supabase.storage.from('report-photos').remove(uploadedPaths).catch(() => {});
    }
    throw err;
  }
}
