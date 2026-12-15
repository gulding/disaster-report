import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Nedostaju VITE_SUPABASE_URL ili VITE_SUPABASE_ANON_KEY varijable okruženja. Kopirajte web/.env.example u web/.env.'
  );
}

export const API_GATEWAY_URL =
  ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/+$/, '') || null;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

export function getPhotoPublicUrl(path: string): string {
  const { data } = supabase.storage.from('report-photos').getPublicUrl(path);
  return data.publicUrl;
}
