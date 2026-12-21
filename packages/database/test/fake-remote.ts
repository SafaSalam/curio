import type { Catalog } from '@curio/content';
import { assignDay, deliveryKey, slotsForDate, addDays } from '@curio/scheduling';
import type { DailyReadingStatus, Slot } from '@curio/types';
import type { RemoteApi, RemoteProfile, RemoteReading } from '../src/remote';
import {
  mergeProgress,
  type LocalPrefs,
  type LocalProgress,
  type LocalReflection,
} from '../src/state';

/** In-memory stand-in for one user's Supabase rows, with the same merge semantics as the DB. */
export class FakeServer {
  online = true;
  profile: RemoteProfile = {
    displayName: null,
    timezone: 'UTC',
    morningDeliveryTime: '09:00',
    eveningDeliveryTime: '19:00',
    desktopNotifications: true,
    popupDelivery: true,
    onboarded: false,
  };
  readings = new Map<string, RemoteReading>();
  progress = new Map<string, LocalProgress>();
  saved = new Map<string, string>();
  reflections = new Map<string, LocalReflection>();
  deliveryLog: { key: string; outcome: string }[] = [];
  calls = 0;
  constructor(
    private catalog: Catalog,
    readonly userId = 'user-1',
  ) {}

  api(): RemoteApi {
    const guard = async () => {
      this.calls++;
      if (!this.online) throw new Error('network unreachable');
    };
    const prefs = () => ({ ...this.profile }) as unknown as LocalPrefs;
    return {
      fetchProfile: async () => (await guard(), { ...this.profile }),
      updateProfile: async (p) => {
        await guard();
        const {
          displayName,
          timezone,
          morningDeliveryTime,
          eveningDeliveryTime,
          desktopNotifications,
          popupDelivery,
          onboarded,
        } = p;
        this.profile = {
          displayName,
          timezone,
          morningDeliveryTime,
          eveningDeliveryTime,
          desktopNotifications,
          popupDelivery,
          onboarded,
        };
        for (const r of this.readings.values()) {
          if (r.status === 'scheduled')
            r.scheduledFor = slotsForDate(r.localDate, prefs())
              .find((s) => s.slot === r.slot)!
              .at.toISOString();
        }
      },
      assign: async (from, days) => {
        await guard();
        const completed = new Set(
          [...this.progress].filter(([, p]) => p.completedAt).map(([id]) => id),
        );
        for (let i = 0; i < days; i++) {
          const d = addDays(from, i);
          const history = [...this.readings.values()].map((r) => ({
            articleId: r.articleId,
            localDate: r.localDate,
            slot: r.slot,
          }));
          for (const a of assignDay({
            userId: `server-${this.userId}`,
            localDate: d,
            catalog: this.catalog.articles,
            history,
            completed,
          })) {
            const key = deliveryKey(d, a.slot);
            if (this.readings.has(key)) continue;
            this.readings.set(key, {
              articleId: a.articleId,
              localDate: d,
              slot: a.slot,
              scheduledFor: slotsForDate(d, prefs())
                .find((s) => s.slot === a.slot)!
                .at.toISOString(),
              status: 'scheduled',
              isRerun: a.isRerun,
            });
          }
        }
        return [...this.readings.values()].filter(
          (r) => r.localDate >= from && r.localDate < addDays(from, days),
        );
      },
      fetchReadings: async (since) => (
        await guard(),
        [...this.readings.values()].filter((r) => r.localDate >= since)
      ),
      setReadingStatus: async (d: string, slot: Slot, status: DailyReadingStatus) => {
        await guard();
        const r = this.readings.get(deliveryKey(d, slot));
        if (r && r.status !== 'completed') r.status = status;
      },
      fetchProgress: async () => (
        await guard(),
        [...this.progress].map(([articleId, p]) => ({ articleId, ...p }))
      ),
      upsertProgress: async (id, p) => {
        await guard();
        this.progress.set(id, mergeProgress(this.progress.get(id), p));
        if (this.progress.get(id)!.completedAt)
          for (const r of this.readings.values()) if (r.articleId === id) r.status = 'completed';
      },
      fetchSaved: async () => (
        await guard(),
        [...this.saved].map(([articleId, savedAt]) => ({ articleId, savedAt }))
      ),
      setSaved: async (id, saved, at) => {
        await guard();
        if (saved) {
          if (!this.saved.has(id)) this.saved.set(id, at);
        } else this.saved.delete(id);
      },
      fetchReflections: async () => (await guard(), [...this.reflections.values()]),
      insertReflection: async (r) => {
        await guard();
        this.reflections.set(r.id, r);
      },
      logDelivery: async (key, outcome) => {
        await guard();
        this.deliveryLog.push({ key, outcome });
      },
      registerDevice: async () => guard(),
      listDevices: async () => (await guard(), []),
    };
  }
}
