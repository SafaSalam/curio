import kv from 'expo-sqlite/kv-store';

/** Supabase keeps its session in SQLite on the phone. */
export async function authStorage() {
  return kv;
}
