const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
const forceDemo = import.meta.env.VITE_DEMO_MODE === 'true';

/** Demo mode when no Supabase credentials (or forced). Full local persistence. */
export const isDemoMode = forceDemo || !url || !anon;

export const supabaseConfig = {
  url: url ?? '',
  anonKey: anon ?? '',
};
