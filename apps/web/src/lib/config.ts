import { supabaseConfigFrom } from '@curio/database';

/** Public (anon) Supabase config. Null → the app runs in guest-only mode. */
export const supabaseConfig = supabaseConfigFrom(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '');

export function absoluteUrl(path: string): string {
  const base = siteUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}${path}`;
}
