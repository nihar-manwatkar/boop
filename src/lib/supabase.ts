import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseConfig, usesSupabase } from './config';

export const supabase: SupabaseClient | null = !usesSupabase
  ? null
  : createClient(supabaseConfig.url, supabaseConfig.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
