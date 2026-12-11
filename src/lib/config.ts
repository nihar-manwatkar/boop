const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
const forceDemo = import.meta.env.VITE_DEMO_MODE === 'true';

/** Local-only browser storage. Alpha and production use the shared backend unless this is forced. */
export const isDemoMode = forceDemo;

/** Supabase stays available when keys are present and local demo is not forced. */
export const usesSupabase = !forceDemo && Boolean(url && anon);

export const supabaseConfig = {
  url: url ?? '',
  anonKey: anon ?? '',
};
