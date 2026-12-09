import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isDemoMode, supabaseConfig } from './config';

export const supabase: SupabaseClient | null = isDemoMode
  ? null
  : createClient(supabaseConfig.url, supabaseConfig.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
