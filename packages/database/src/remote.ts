import type { DailyReadingStatus, Platform, Slot } from '@curio/types';
import type { DeliveryOutcome, LocalPrefs, LocalProgress, LocalReflection } from './state';

/** Server-side reading assignment as returned by `assign_daily_readings`. */
export interface RemoteReading {
  articleId: string;
  localDate: string;
  slot: Slot;
  scheduledFor: string;
  status: DailyReadingStatus;
  isRerun: boolean;
}

export interface RemoteProfile {
  displayName: string | null;
  timezone: string;
  morningDeliveryTime: string;
  eveningDeliveryTime: string;
  desktopNotifications: boolean;
  popupDelivery: boolean;
  onboarded: boolean;
}

/**
 * Everything the store needs from the backend. Implemented by
 * `SupabaseRemote`; tests use an in-memory fake. Every method may throw
 * (offline, auth expired…) — the store queues and retries.
 */
export interface RemoteApi {
  fetchProfile(): Promise<RemoteProfile | null>;
  updateProfile(prefs: LocalPrefs): Promise<void>;
  assign(fromDate: string, days: number): Promise<RemoteReading[]>;
  fetchReadings(sinceDate: string): Promise<RemoteReading[]>;
  setReadingStatus(localDate: string, slot: Slot, status: DailyReadingStatus): Promise<void>;
  fetchProgress(): Promise<(LocalProgress & { articleId: string })[]>;
  upsertProgress(articleId: string, p: LocalProgress): Promise<void>;
  fetchSaved(): Promise<{ articleId: string; savedAt: string }[]>;
  setSaved(articleId: string, saved: boolean, at: string): Promise<void>;
  fetchReflections(): Promise<LocalReflection[]>;
  insertReflection(r: LocalReflection): Promise<void>;
  logDelivery(
    key: string,
    outcome: DeliveryOutcome,
    detail: string | null,
    deviceId: string | null,
  ): Promise<void>;
  registerDevice(d: {
    id: string;
    platform: Platform;
    pushToken: string | null;
    label: string | null;
  }): Promise<void>;
  listDevices(): Promise<
    { id: string; platform: Platform; label: string | null; lastSeenAt: string }[]
  >;
}

/** Errors that will not succeed on retry (validation, permissions). */
export class PermanentRemoteError extends Error {}
