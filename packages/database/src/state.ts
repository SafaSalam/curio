import type { DailyReadingStatus, LocalDate, LocalTime, Slot } from '@curio/types';
import { DEFAULT_EVENING_TIME, DEFAULT_MORNING_TIME } from '@curio/types';

/** Persisted client state. Everything the UI shows is read from here (offline-first). */
export interface LocalState {
  version: 1;
  /** Supabase user id, or a random `guest:` id in guest mode. */
  userId: string;
  mode: 'guest' | 'account';
  email: string | null;
  prefs: LocalPrefs;
  /** key = `YYYY-MM-DD:slot` */
  assignments: Record<string, LocalAssignment>;
  progress: Record<string, LocalProgress>;
  saved: Record<string, { savedAt: string }>;
  reflections: LocalReflection[];
  /** Delivery keys already presented/handled on this device (popup / notification / missed). */
  deliveries: Record<string, { outcome: DeliveryOutcome; at: string }>;
  outbox: OutboxOp[];
  sync: { lastPulledAt: string | null; failures: number; lastError: string | null };
  /** Last time the local scheduler ran (for sleep/restart catch-up). */
  schedulerLastRunAt: string | null;
}

export type DeliveryOutcome = 'popup' | 'notification' | 'missed' | 'failed' | 'opened';

export interface LocalPrefs {
  displayName: string | null;
  timezone: string;
  morningDeliveryTime: LocalTime;
  eveningDeliveryTime: LocalTime;
  desktopNotifications: boolean;
  popupDelivery: boolean;
  theme: 'system' | 'light' | 'dark';
  reduceMotion: boolean;
  onboarded: boolean;
}

export interface LocalAssignment {
  articleId: string;
  localDate: LocalDate;
  slot: Slot;
  scheduledFor: string;
  status: DailyReadingStatus;
  isRerun: boolean;
  /** True when computed on-device and not yet confirmed by the server. */
  provisional: boolean;
}

export interface LocalProgress {
  progress: number;
  completedAt: string | null;
  durationSeconds: number;
  updatedAt: string;
}

export interface LocalReflection {
  id: string;
  articleId: string;
  response: string;
  createdAt: string;
}

export type OutboxOp =
  | { id: string; kind: 'progress'; articleId: string; at: string }
  | { id: string; kind: 'save'; articleId: string; saved: boolean; at: string }
  | { id: string; kind: 'reflection'; reflectionId: string; at: string }
  | { id: string; kind: 'profile'; at: string }
  | { id: string; kind: 'reading-status'; key: string; status: DailyReadingStatus; at: string }
  | {
      id: string;
      kind: 'delivery-log';
      key: string;
      outcome: DeliveryOutcome;
      detail: string | null;
      at: string;
    };

export function defaultPrefs(timezone: string): LocalPrefs {
  return {
    displayName: null,
    timezone,
    morningDeliveryTime: DEFAULT_MORNING_TIME,
    eveningDeliveryTime: DEFAULT_EVENING_TIME,
    desktopNotifications: true,
    popupDelivery: true,
    theme: 'system',
    reduceMotion: false,
    onboarded: false,
  };
}

export function emptyState(userId: string, mode: LocalState['mode'], timezone: string): LocalState {
  return {
    version: 1,
    userId,
    mode,
    email: null,
    prefs: defaultPrefs(timezone),
    assignments: {},
    progress: {},
    saved: {},
    reflections: [],
    deliveries: {},
    outbox: [],
    sync: { lastPulledAt: null, failures: 0, lastError: null },
    schedulerLastRunAt: null,
  };
}

/** Same merge rule as the database trigger: progress/duration only grow; earliest completion wins. */
export function mergeProgress(a: LocalProgress | undefined, b: LocalProgress): LocalProgress {
  if (!a) return { ...b, progress: b.completedAt ? 100 : b.progress };
  const completedAt =
    a.completedAt && b.completedAt
      ? a.completedAt < b.completedAt
        ? a.completedAt
        : b.completedAt
      : (a.completedAt ?? b.completedAt);
  return {
    progress: completedAt ? 100 : Math.max(a.progress, b.progress),
    completedAt,
    durationSeconds: Math.max(a.durationSeconds, b.durationSeconds),
    updatedAt: a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt,
  };
}
