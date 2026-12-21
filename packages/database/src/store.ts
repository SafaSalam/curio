import type { Catalog } from '@curio/content';
import { CatalogIndex } from '@curio/content';
import {
  addDays,
  assignDay,
  catchUp,
  deliveryKey,
  isValidTimeZone,
  localDateOf,
  scheduleChanged,
  slotsForDate,
  validatePreferences,
  type AssignmentRecord,
  type DeliverySlot,
} from '@curio/scheduling';
import type { Article, DailyReadingStatus, Platform, Slot } from '@curio/types';
import { backoffMs, clamp, createLogger, uuid, type Logger } from '@curio/utils';
import { PermanentRemoteError, type RemoteApi, type RemoteReading } from './remote';
import {
  emptyState,
  mergeProgress,
  type DeliveryOutcome,
  type LocalAssignment,
  type LocalPrefs,
  type LocalState,
  type OutboxOp,
} from './state';
import type { StorageAdapter } from './storage';

const STATE_KEY = 'curio.state.v1';
/** How many local days ahead to assign and cache (offline delivery). */
export const PRELOAD_DAYS = 3;

export interface StoreOptions {
  storage: StorageAdapter;
  catalog: Catalog;
  platform: Platform;
  deviceId?: string;
  remote?: RemoteApi | null;
  now?: () => Date;
  logger?: Logger;
  /** Device timezone used for new guests. */
  timezone?: string;
}

export interface TodayView {
  localDate: string;
  morning: (LocalAssignment & { article: Article; key: string }) | null;
  evening: (LocalAssignment & { article: Article; key: string }) | null;
}

export interface SyncResult {
  ok: boolean;
  pushed: number;
  pending: number;
  error: string | null;
}

type Listener = (s: LocalState) => void;

/**
 * Offline-first client store shared by web, desktop and mobile.
 *
 * - Every mutation is applied locally first, persisted, and queued in an
 *   outbox; `sync()` pushes the outbox to Supabase and pulls remote changes.
 * - Guest mode is the same store with no remote.
 * - Merge rules match the database triggers, so devices converge.
 */
export class CurioStore {
  state: LocalState;
  readonly index: CatalogIndex;
  readonly log: Logger;
  private listeners = new Set<Listener>();
  private remote: RemoteApi | null;
  private now: () => Date;
  private syncing: Promise<SyncResult> | null = null;
  private persistChain: Promise<void> = Promise.resolve();

  private constructor(
    private opts: StoreOptions,
    state: LocalState,
  ) {
    this.state = state;
    this.index = new CatalogIndex(opts.catalog);
    this.remote = opts.remote ?? null;
    this.now = opts.now ?? (() => new Date());
    this.log = opts.logger ?? createLogger('store');
  }

  static async open(opts: StoreOptions): Promise<CurioStore> {
    const tz = opts.timezone && isValidTimeZone(opts.timezone) ? opts.timezone : 'UTC';
    let state: LocalState | null = null;
    try {
      const raw = await opts.storage.getItem(STATE_KEY);
      if (raw) state = JSON.parse(raw) as LocalState;
      if (state && state.version !== 1) state = null;
    } catch {
      state = null; // corrupted storage: start fresh rather than crash
    }
    const store = new CurioStore(opts, state ?? emptyState(`guest:${uuid()}`, 'guest', tz));
    if (!state) await store.persist();
    return store;
  }

  // ── subscription ──────────────────────────────────────────────────────────

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private async commit(mutate: (s: LocalState) => void): Promise<void> {
    const next = structuredClone(this.state);
    mutate(next);
    this.state = next;
    for (const l of this.listeners) l(next);
    await this.persist();
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(this.state);
    this.persistChain = this.persistChain
      .then(() => this.opts.storage.setItem(STATE_KEY, snapshot))
      .catch((e) => this.log.error('failed to persist state', String(e)));
    return this.persistChain;
  }

  private enqueue(s: LocalState, op: OutboxOp) {
    if (s.mode !== 'account') return;
    // Coalesce: only the latest op per target matters for idempotent upserts.
    s.outbox = s.outbox.filter((o) => !sameTarget(o, op));
    s.outbox.push(op);
  }

  // ── identity ──────────────────────────────────────────────────────────────

  get isGuest(): boolean {
    return this.state.mode === 'guest';
  }

  /**
   * Switch to a signed-in account. Guest reading history (progress, saves,
   * reflections) is carried over and queued for upload.
   */
  async signIn(userId: string, email: string | null, remote: RemoteApi): Promise<void> {
    this.remote = remote;
    const wasGuest = this.state.mode === 'guest';
    const sameUser = this.state.userId === userId;
    await this.commit((s) => {
      if (!sameUser && !wasGuest) {
        // A different account on this device: start clean, keep device prefs.
        const prefs = s.prefs;
        Object.assign(s, emptyState(userId, 'account', prefs.timezone), { prefs });
      }
      s.userId = userId;
      s.mode = 'account';
      s.email = email;
      if (wasGuest) {
        const at = this.now().toISOString();
        for (const id of Object.keys(s.progress))
          this.enqueue(s, { id: uuid(), kind: 'progress', articleId: id, at });
        for (const id of Object.keys(s.saved))
          this.enqueue(s, { id: uuid(), kind: 'save', articleId: id, saved: true, at });
        for (const r of s.reflections)
          this.enqueue(s, { id: uuid(), kind: 'reflection', reflectionId: r.id, at });
        // guest assignments are device-local; the server becomes canonical
        s.assignments = {};
      }
    });
  }

  async signOut(): Promise<void> {
    this.remote = null;
    const prefs = this.state.prefs;
    await this.commit((s) => {
      Object.assign(s, emptyState(`guest:${uuid()}`, 'guest', prefs.timezone), { prefs });
    });
  }

  attachRemote(remote: RemoteApi | null) {
    this.remote = remote;
  }

  // ── preferences ───────────────────────────────────────────────────────────

  async updatePrefs(patch: Partial<LocalPrefs>): Promise<void> {
    const next = { ...this.state.prefs, ...patch };
    validatePreferences(next);
    const rescheduled = scheduleChanged(this.state.prefs, next);
    await this.commit((s) => {
      s.prefs = next;
      if (rescheduled) recomputeScheduledFor(s, this.now());
      this.enqueue(s, { id: uuid(), kind: 'profile', at: this.now().toISOString() });
    });
  }

  // ── assignments ───────────────────────────────────────────────────────────

  localToday(now = this.now()): string {
    return localDateOf(now, this.state.prefs.timezone);
  }

  /**
   * Make sure today and the next few days have assignments, preferring the
   * server (canonical) and falling back to the seeded on-device engine.
   */
  async ensureAssignments(now = this.now(), days = PRELOAD_DAYS): Promise<LocalAssignment[]> {
    const today = this.localToday(now);
    const dates = Array.from({ length: days }, (_, i) => addDays(today, i));
    if (this.state.mode === 'account' && this.remote) {
      try {
        const rows = await this.remote.assign(today, days);
        await this.applyRemoteReadings(rows);
      } catch (e) {
        this.log.warn('server assignment unavailable, using on-device engine', String(e));
      }
    }
    const missing = dates.filter(
      (d) =>
        !this.state.assignments[deliveryKey(d, 'morning')] ||
        !this.state.assignments[deliveryKey(d, 'evening')],
    );
    if (missing.length) {
      await this.commit((s) => {
        for (const d of missing) assignLocally(s, this.index, d);
      });
    }
    return dates
      .flatMap((d) =>
        (['morning', 'evening'] as Slot[]).map(
          (slot) => this.state.assignments[deliveryKey(d, slot)]!,
        ),
      )
      .filter(Boolean);
  }

  private async applyRemoteReadings(rows: RemoteReading[]) {
    if (!rows.length) return;
    await this.commit((s) => {
      for (const r of rows) {
        if (!this.index.byId.has(r.articleId)) continue; // unknown to this build's catalog
        const key = deliveryKey(r.localDate, r.slot);
        const local = s.assignments[key];
        s.assignments[key] = {
          articleId: r.articleId,
          localDate: r.localDate,
          slot: r.slot,
          scheduledFor: r.scheduledFor,
          status: strongerStatus(
            local?.articleId === r.articleId ? local.status : undefined,
            r.status,
          ),
          isRerun: r.isRerun,
          provisional: false,
        };
      }
    });
  }

  today(now = this.now()): TodayView {
    const localDate = this.localToday(now);
    const pick = (slot: Slot) => {
      const key = deliveryKey(localDate, slot);
      const a = this.state.assignments[key];
      const article = a ? this.index.byId.get(a.articleId) : undefined;
      return a && article ? { ...a, article, key } : null;
    };
    return { localDate, morning: pick('morning'), evening: pick('evening') };
  }

  /** Past assignments, newest first — the archive (missed lessons live here, no backlog). */
  history(now = this.now()) {
    const today = this.localToday(now);
    return Object.entries(this.state.assignments)
      .filter(([, a]) => a.localDate <= today)
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([key, a]) => ({ key, ...a, article: this.index.byId.get(a.articleId)! }))
      .filter((x) => x.article);
  }

  async setReadingStatus(key: string, status: DailyReadingStatus): Promise<void> {
    const a = this.state.assignments[key];
    if (!a || strongerStatus(a.status, status) === a.status) return;
    await this.commit((s) => {
      s.assignments[key]!.status = status;
      this.enqueue(s, {
        id: uuid(),
        kind: 'reading-status',
        key,
        status,
        at: this.now().toISOString(),
      });
    });
  }

  // ── delivery bookkeeping (desktop popups / mobile notifications) ─────────

  isDelivered(key: string): boolean {
    return Boolean(this.state.deliveries[key]);
  }

  async markDelivery(
    key: string,
    outcome: DeliveryOutcome,
    detail: string | null = null,
  ): Promise<boolean> {
    // Duplicate-delivery guard: once a key is handled it is never delivered again.
    if (this.state.deliveries[key] && outcome !== 'opened' && outcome !== 'failed') return false;
    await this.commit((s) => {
      s.deliveries[key] = { outcome, at: this.now().toISOString() };
      const a = s.assignments[key];
      if (a) {
        const status: DailyReadingStatus =
          outcome === 'missed'
            ? 'missed'
            : outcome === 'opened'
              ? 'opened'
              : outcome === 'failed'
                ? a.status
                : 'delivered';
        if (strongerStatus(a.status, status) !== a.status) {
          a.status = status;
          this.enqueue(s, {
            id: uuid(),
            kind: 'reading-status',
            key,
            status,
            at: this.now().toISOString(),
          });
        }
      }
      this.enqueue(s, {
        id: uuid(),
        kind: 'delivery-log',
        key,
        outcome,
        detail,
        at: this.now().toISOString(),
      });
      // Keep the map bounded.
      const keys = Object.keys(s.deliveries).sort();
      for (const k of keys.slice(0, Math.max(0, keys.length - 120))) delete s.deliveries[k];
    });
    return true;
  }

  /**
   * Run the local delivery scheduler once. Returns the delivery to present
   * now (if any). Safe to call repeatedly: on launch, on a timer, after wake.
   */
  async runScheduler(now = this.now()): Promise<DeliverySlot | null> {
    const last = this.state.schedulerLastRunAt
      ? new Date(this.state.schedulerLastRunAt)
      : new Date(now.getTime() - 60_000);
    const handled = new Set(Object.keys(this.state.deliveries));
    for (const [key, a] of Object.entries(this.state.assignments))
      if (a.status === 'completed') handled.add(key);
    const { deliverNow, missed } = catchUp(now, last, this.state.prefs, handled);
    for (const m of missed) {
      if (this.state.assignments[m.key])
        await this.markDelivery(m.key, 'missed', 'device asleep, offline or app not running');
    }
    await this.commit((s) => {
      s.schedulerLastRunAt = now.toISOString();
    });
    if (deliverNow) await this.ensureAssignments(now);
    return deliverNow && this.state.assignments[deliverNow.key] ? deliverNow : null;
  }

  // ── reading ───────────────────────────────────────────────────────────────

  progressOf(articleId: string) {
    return this.state.progress[articleId] ?? null;
  }

  async recordProgress(articleId: string, percentage: number, addSeconds = 0): Promise<void> {
    if (!this.index.byId.has(articleId)) throw new Error(`Unknown article ${articleId}`);
    const at = this.now().toISOString();
    const prev = this.state.progress[articleId];
    const pct = clamp(Math.round(percentage * 100) / 100, 0, 100);
    if (prev && prev.progress >= pct && addSeconds === 0) return;
    await this.commit((s) => {
      s.progress[articleId] = mergeProgress(prev, {
        progress: pct,
        completedAt: null,
        durationSeconds: (prev?.durationSeconds ?? 0) + Math.max(0, Math.round(addSeconds)),
        updatedAt: at,
      });
      this.enqueue(s, { id: uuid(), kind: 'progress', articleId, at });
    });
  }

  async complete(articleId: string): Promise<void> {
    if (!this.index.byId.has(articleId)) throw new Error(`Unknown article ${articleId}`);
    if (this.state.progress[articleId]?.completedAt) return; // idempotent
    const at = this.now().toISOString();
    await this.commit((s) => {
      s.progress[articleId] = mergeProgress(s.progress[articleId], {
        progress: 100,
        completedAt: at,
        durationSeconds: 0,
        updatedAt: at,
      });
      for (const a of Object.values(s.assignments))
        if (a.articleId === articleId) a.status = 'completed';
      this.enqueue(s, { id: uuid(), kind: 'progress', articleId, at });
    });
  }

  isSaved(articleId: string): boolean {
    return Boolean(this.state.saved[articleId]);
  }

  async setSaved(articleId: string, saved: boolean): Promise<void> {
    if (!this.index.byId.has(articleId)) throw new Error(`Unknown article ${articleId}`);
    if (this.isSaved(articleId) === saved) return;
    const at = this.now().toISOString();
    await this.commit((s) => {
      if (saved) s.saved[articleId] = { savedAt: at };
      else delete s.saved[articleId];
      this.enqueue(s, { id: uuid(), kind: 'save', articleId, saved, at });
    });
  }

  async addReflection(articleId: string, response: string): Promise<void> {
    const text = response.trim();
    if (!text) throw new Error('Reflection is empty');
    if (text.length > 4000) throw new Error('Reflection is too long (4,000 characters max)');
    const r = { id: uuid(), articleId, response: text, createdAt: this.now().toISOString() };
    await this.commit((s) => {
      s.reflections.push(r);
      this.enqueue(s, { id: uuid(), kind: 'reflection', reflectionId: r.id, at: r.createdAt });
    });
  }

  completedIds(): string[] {
    return Object.entries(this.state.progress)
      .filter(([, p]) => p.completedAt)
      .sort(([, a], [, b]) => (a.completedAt! < b.completedAt! ? 1 : -1))
      .map(([id]) => id);
  }

  // ── sync ──────────────────────────────────────────────────────────────────

  get pendingOps(): number {
    return this.state.outbox.length;
  }

  /** Earliest time the next automatic sync should run (exponential backoff after failures). */
  nextSyncDelayMs(): number {
    return backoffMs(this.state.sync.failures);
  }

  sync(): Promise<SyncResult> {
    if (!this.syncing) this.syncing = this.doSync().finally(() => (this.syncing = null));
    return this.syncing;
  }

  private async doSync(): Promise<SyncResult> {
    const remote = this.remote;
    if (this.state.mode !== 'account' || !remote)
      return { ok: true, pushed: 0, pending: 0, error: null };
    let pushed = 0;
    try {
      // 1) push
      for (const op of [...this.state.outbox]) {
        try {
          await this.pushOp(remote, op);
        } catch (e) {
          if (!(e instanceof PermanentRemoteError)) throw e;
          this.log.error('dropping rejected change', { op, error: e.message });
        }
        pushed++;
        await this.commit((s) => {
          s.outbox = s.outbox.filter((o) => o.id !== op.id);
        });
      }
      // 2) pull
      const since = addDays(this.localToday(), -60);
      const [profile, readings, progress, saved, reflections] = await Promise.all([
        remote.fetchProfile(),
        remote.fetchReadings(since),
        remote.fetchProgress(),
        remote.fetchSaved(),
        remote.fetchReflections(),
      ]);
      await this.applyRemoteReadings(readings);
      await this.commit((s) => {
        if (profile && !s.outbox.some((o) => o.kind === 'profile')) {
          const { theme, reduceMotion } = s.prefs;
          s.prefs = { ...s.prefs, ...profile, theme, reduceMotion };
          recomputeScheduledFor(s, this.now());
        }
        for (const p of progress)
          s.progress[p.articleId] = mergeProgress(s.progress[p.articleId], p);
        for (const [id, p] of Object.entries(s.progress)) {
          if (p.completedAt)
            for (const a of Object.values(s.assignments))
              if (a.articleId === id) a.status = 'completed';
        }
        // Saved: server is the truth, except for changes still waiting in the outbox.
        const pendingSaves = new Map(
          s.outbox.filter((o) => o.kind === 'save').map((o) => [o.articleId, o]),
        );
        const next: LocalState['saved'] = {};
        for (const r of saved) next[r.articleId] = { savedAt: r.savedAt };
        for (const [id, op] of pendingSaves) {
          if (op.kind !== 'save') continue;
          if (op.saved) next[id] = { savedAt: op.at };
          else delete next[id];
        }
        s.saved = next;
        const known = new Set(s.reflections.map((r) => r.id));
        for (const r of reflections) if (!known.has(r.id)) s.reflections.push(r);
        s.sync = { lastPulledAt: this.now().toISOString(), failures: 0, lastError: null };
      });
      return { ok: true, pushed, pending: this.state.outbox.length, error: null };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.log.warn('sync failed; will retry', message);
      await this.commit((s) => {
        s.sync = { ...s.sync, failures: s.sync.failures + 1, lastError: message };
      });
      return { ok: false, pushed, pending: this.state.outbox.length, error: message };
    }
  }

  private async pushOp(remote: RemoteApi, op: OutboxOp) {
    const s = this.state;
    switch (op.kind) {
      case 'progress': {
        const p = s.progress[op.articleId];
        if (p) await remote.upsertProgress(op.articleId, p);
        return;
      }
      case 'save':
        return remote.setSaved(op.articleId, op.saved, op.at);
      case 'reflection': {
        const r = s.reflections.find((x) => x.id === op.reflectionId);
        if (r) await remote.insertReflection(r);
        return;
      }
      case 'profile':
        return remote.updateProfile(s.prefs);
      case 'reading-status': {
        const a = s.assignments[op.key];
        if (a && !a.provisional) await remote.setReadingStatus(a.localDate, a.slot, op.status);
        return;
      }
      case 'delivery-log':
        return remote.logDelivery(op.key, op.outcome, op.detail, this.opts.deviceId ?? null);
    }
  }
}

// ── helpers ─────────────────────────────────────────────────────────────────

const STATUS_RANK: Record<DailyReadingStatus, number> = {
  scheduled: 0,
  missed: 1,
  delivered: 2,
  opened: 3,
  completed: 4,
};

/** Statuses only move forward (a completed lesson never becomes "missed"). */
export function strongerStatus(
  a: DailyReadingStatus | undefined,
  b: DailyReadingStatus,
): DailyReadingStatus {
  if (!a) return b;
  return STATUS_RANK[b] > STATUS_RANK[a] ? b : a;
}

function sameTarget(a: OutboxOp, b: OutboxOp): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'progress':
    case 'save':
      return a.articleId === (b as typeof a).articleId;
    case 'profile':
      return true;
    case 'reading-status':
      return a.key === (b as typeof a).key;
    default:
      return false; // reflections and delivery logs are append-only
  }
}

function assignLocally(s: LocalState, index: CatalogIndex, localDate: string) {
  const history: AssignmentRecord[] = Object.values(s.assignments).map((a) => ({
    articleId: a.articleId,
    localDate: a.localDate,
    slot: a.slot,
  }));
  const completed = new Set(
    Object.entries(s.progress)
      .filter(([, p]) => p.completedAt)
      .map(([id]) => id),
  );
  const picks = assignDay({
    userId: s.userId,
    localDate,
    catalog: index.approved,
    history,
    completed,
  });
  const slots = slotsForDate(localDate, s.prefs);
  for (const p of picks) {
    const key = deliveryKey(localDate, p.slot);
    if (s.assignments[key]) continue;
    s.assignments[key] = {
      articleId: p.articleId,
      localDate,
      slot: p.slot,
      scheduledFor: slots.find((x) => x.slot === p.slot)!.at.toISOString(),
      status: completed.has(p.articleId) ? 'completed' : 'scheduled',
      isRerun: p.isRerun,
      provisional: s.mode === 'account',
    };
  }
}

function recomputeScheduledFor(s: LocalState, now: Date) {
  const yesterday = addDays(localDateOf(now, s.prefs.timezone), -1);
  for (const a of Object.values(s.assignments)) {
    if (a.localDate < yesterday || a.status !== 'scheduled') continue;
    a.scheduledFor = slotsForDate(a.localDate, s.prefs)
      .find((x) => x.slot === a.slot)!
      .at.toISOString();
  }
}
