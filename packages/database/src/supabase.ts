import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DailyReadingStatus, Platform, Slot } from '@curio/types';
import {
  PermanentRemoteError,
  type RemoteApi,
  type RemoteProfile,
  type RemoteReading,
} from './remote';
import type { DeliveryOutcome, LocalPrefs, LocalProgress, LocalReflection } from './state';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/** Read public Supabase config; returns null when not configured (guest-only builds). */
export function supabaseConfigFrom(
  url: string | undefined,
  anonKey: string | undefined,
): SupabaseConfig | null {
  if (!url || !anonKey || url.includes('your-project-ref')) return null;
  if (!/^https?:\/\//.test(url)) return null;
  return { url, anonKey };
}

export function createSupabase(
  config: SupabaseConfig,
  options: {
    storage?: {
      getItem(k: string): unknown;
      setItem(k: string, v: string): unknown;
      removeItem(k: string): unknown;
    };
    detectSessionInUrl?: boolean;
  } = {},
): SupabaseClient {
  return createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: options.detectSessionInUrl ?? true,
      flowType: 'pkce',
      ...(options.storage ? { storage: options.storage as never } : {}),
    },
  });
}

type PgError = { code?: string; message: string } | null;

function check(error: PgError, what: string): void {
  if (!error) return;
  // 22xxx data exceptions, 23xxx constraint violations, 42501 permission → retrying won't help
  if (error.code && /^(22|23|42501|PGRST1)/.test(error.code)) {
    throw new PermanentRemoteError(`${what}: ${error.message}`);
  }
  throw new Error(`${what}: ${error.message}`);
}

const hhmm = (t: string) => t.slice(0, 5);

interface ReadingRow {
  article_id: string;
  local_date: string;
  slot: Slot;
  scheduled_for: string;
  status: DailyReadingStatus;
  is_rerun: boolean;
}
const toReading = (r: ReadingRow): RemoteReading => ({
  articleId: r.article_id,
  localDate: r.local_date,
  slot: r.slot,
  scheduledFor: new Date(r.scheduled_for).toISOString(),
  status: r.status,
  isRerun: r.is_rerun,
});

/** RemoteApi backed by Supabase (RLS enforces per-user access server-side). */
export class SupabaseRemote implements RemoteApi {
  constructor(
    private sb: SupabaseClient,
    private userId: string,
  ) {}

  async fetchProfile(): Promise<RemoteProfile | null> {
    const { data, error } = await this.sb
      .from('profiles')
      .select('*')
      .eq('id', this.userId)
      .maybeSingle();
    check(error, 'fetch profile');
    if (!data) return null;
    return {
      displayName: data.display_name,
      timezone: data.timezone,
      morningDeliveryTime: hhmm(data.morning_delivery_time),
      eveningDeliveryTime: hhmm(data.evening_delivery_time),
      desktopNotifications: data.desktop_notifications,
      popupDelivery: data.popup_delivery,
      onboarded: data.onboarded_at !== null,
    };
  }

  async updateProfile(p: LocalPrefs): Promise<void> {
    const { error } = await this.sb
      .from('profiles')
      .update({
        display_name: p.displayName,
        timezone: p.timezone,
        morning_delivery_time: p.morningDeliveryTime,
        evening_delivery_time: p.eveningDeliveryTime,
        desktop_notifications: p.desktopNotifications,
        popup_delivery: p.popupDelivery,
        ...(p.onboarded ? { onboarded_at: new Date().toISOString() } : {}),
      })
      .eq('id', this.userId);
    check(error, 'update profile');
  }

  async assign(fromDate: string, days: number): Promise<RemoteReading[]> {
    const { data, error } = await this.sb.rpc('assign_daily_readings', {
      p_from: fromDate,
      p_days: days,
    });
    check(error, 'assign readings');
    return ((data ?? []) as ReadingRow[]).map(toReading);
  }

  async fetchReadings(sinceDate: string): Promise<RemoteReading[]> {
    const { data, error } = await this.sb
      .from('daily_readings')
      .select('article_id, local_date, slot, scheduled_for, status, is_rerun')
      .gte('local_date', sinceDate)
      .order('local_date', { ascending: false });
    check(error, 'fetch readings');
    return ((data ?? []) as ReadingRow[]).map(toReading);
  }

  async setReadingStatus(localDate: string, slot: Slot, status: DailyReadingStatus): Promise<void> {
    const { error } = await this.sb
      .from('daily_readings')
      .update({ status })
      .eq('user_id', this.userId)
      .eq('local_date', localDate)
      .eq('slot', slot)
      .neq('status', 'completed');
    check(error, 'update reading status');
  }

  async fetchProgress() {
    const { data, error } = await this.sb
      .from('reading_progress')
      .select(
        'article_id, progress_percentage, completed_at, reading_duration_seconds, updated_at',
      );
    check(error, 'fetch progress');
    return (data ?? []).map((r) => ({
      articleId: r.article_id as string,
      progress: Number(r.progress_percentage),
      completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
      durationSeconds: r.reading_duration_seconds as number,
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  async upsertProgress(articleId: string, p: LocalProgress): Promise<void> {
    // The DB trigger merges (max progress, earliest completion), so blind upserts are safe.
    const { error } = await this.sb.from('reading_progress').upsert(
      {
        user_id: this.userId,
        article_id: articleId,
        progress_percentage: p.progress,
        completed_at: p.completedAt,
        reading_duration_seconds: p.durationSeconds,
      },
      { onConflict: 'user_id,article_id' },
    );
    check(error, 'save progress');
  }

  async fetchSaved() {
    const { data, error } = await this.sb.from('saved_articles').select('article_id, saved_at');
    check(error, 'fetch saved');
    return (data ?? []).map((r) => ({
      articleId: r.article_id as string,
      savedAt: new Date(r.saved_at).toISOString(),
    }));
  }

  async setSaved(articleId: string, saved: boolean, at: string): Promise<void> {
    if (saved) {
      const { error } = await this.sb
        .from('saved_articles')
        .upsert(
          { user_id: this.userId, article_id: articleId, saved_at: at },
          { onConflict: 'user_id,article_id', ignoreDuplicates: true },
        );
      check(error, 'save article');
    } else {
      const { error } = await this.sb
        .from('saved_articles')
        .delete()
        .eq('user_id', this.userId)
        .eq('article_id', articleId);
      check(error, 'unsave article');
    }
  }

  async fetchReflections(): Promise<LocalReflection[]> {
    const { data, error } = await this.sb
      .from('reflections')
      .select('id, article_id, response, created_at');
    check(error, 'fetch reflections');
    return (data ?? []).map((r) => ({
      id: r.id as string,
      articleId: r.article_id as string,
      response: r.response as string,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async insertReflection(r: LocalReflection): Promise<void> {
    const { error } = await this.sb.from('reflections').upsert(
      {
        id: r.id,
        user_id: this.userId,
        article_id: r.articleId,
        response: r.response,
        created_at: r.createdAt,
      },
      { onConflict: 'id', ignoreDuplicates: true },
    );
    check(error, 'save reflection');
  }

  async logDelivery(
    key: string,
    outcome: DeliveryOutcome,
    detail: string | null,
    deviceId: string | null,
  ): Promise<void> {
    const { error } = await this.sb
      .from('delivery_events')
      .insert({ user_id: this.userId, delivery_key: key, outcome, detail, device_id: deviceId });
    // A device row may not exist yet (FK) — retry without it rather than lose the log.
    if (error?.code === '23503' && deviceId) return this.logDelivery(key, outcome, detail, null);
    check(error, 'log delivery');
  }

  async registerDevice(d: {
    id: string;
    platform: Platform;
    pushToken: string | null;
    label: string | null;
  }): Promise<void> {
    const { error } = await this.sb.from('devices').upsert(
      {
        id: d.id,
        user_id: this.userId,
        platform: d.platform,
        push_token: d.pushToken,
        label: d.label,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    check(error, 'register device');
  }

  async listDevices() {
    const { data, error } = await this.sb
      .from('devices')
      .select('id, platform, label, last_seen_at')
      .order('last_seen_at', { ascending: false });
    check(error, 'list devices');
    return (data ?? []).map((r) => ({
      id: r.id as string,
      platform: r.platform as Platform,
      label: r.label as string | null,
      lastSeenAt: new Date(r.last_seen_at).toISOString(),
    }));
  }
}
