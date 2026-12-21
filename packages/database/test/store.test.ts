import { beforeAll, describe, expect, it } from 'vitest';
import { buildCatalog } from '../../content/scripts/build';
import type { Catalog } from '@curio/content';
import { CurioStore } from '../src/store';
import { MemoryStorage } from '../src/storage';
import { FakeServer } from './fake-remote';
import { createLogger } from '@curio/utils';

let catalog: Catalog;
beforeAll(() => {
  catalog = buildCatalog();
});

const quiet = () => createLogger('test', []);
function clock(iso: string) {
  let t = new Date(iso).getTime();
  const now = () => new Date(t);
  return {
    now,
    set: (s: string) => (t = new Date(s).getTime()),
    advance: (ms: number) => (t += ms),
  };
}

async function guest(nowIso = '2026-06-01T08:00:00Z', storage = new MemoryStorage()) {
  const c = clock(nowIso);
  const store = await CurioStore.open({
    storage,
    catalog,
    platform: 'web',
    now: c.now,
    timezone: 'UTC',
    logger: quiet(),
  });
  return { store, clock: c, storage };
}

describe('guest mode', () => {
  it('works fully offline with two lessons a day', async () => {
    const { store } = await guest();
    await store.ensureAssignments();
    const t = store.today();
    expect(t.morning?.article.title).toBeTruthy();
    expect(t.evening?.article.title).toBeTruthy();
    expect(t.morning!.article.domain).not.toBe(t.evening!.article.domain);
    expect(Object.keys(store.state.assignments)).toHaveLength(6); // preloaded 3 days
    expect(store.pendingOps).toBe(0); // guests never queue remote work
  });

  it('persists across restarts (same storage)', async () => {
    const { store, storage } = await guest();
    await store.ensureAssignments();
    const id = store.today().morning!.articleId;
    await store.setSaved(id, true);
    await store.recordProgress(id, 40, 30);
    const reopened = await CurioStore.open({
      storage,
      catalog,
      platform: 'web',
      now: () => new Date('2026-06-01T09:00:00Z'),
      logger: quiet(),
    });
    expect(reopened.today().morning!.articleId).toBe(id);
    expect(reopened.isSaved(id)).toBe(true);
    expect(reopened.progressOf(id)!.progress).toBe(40);
  });

  it('recovers from corrupted storage instead of crashing', async () => {
    const storage = new MemoryStorage();
    await storage.setItem('curio.state.v1', '{not json');
    const { store } = await guest(undefined, storage);
    expect(store.isGuest).toBe(true);
  });

  it('requesting the same day twice never duplicates assignments', async () => {
    const { store } = await guest();
    const a = await store.ensureAssignments();
    const b = await store.ensureAssignments();
    await Promise.all([store.ensureAssignments(), store.ensureAssignments()]);
    expect(b.map((x) => x.articleId)).toEqual(a.map((x) => x.articleId));
    expect(Object.keys(store.state.assignments)).toHaveLength(6);
  });
});

describe('reading', () => {
  it('tracks progress monotonically and completion idempotently', async () => {
    const { store } = await guest();
    await store.ensureAssignments();
    const id = store.today().morning!.articleId;
    await store.recordProgress(id, 30, 20);
    await store.recordProgress(id, 10, 5); // scroll back up
    expect(store.progressOf(id)).toMatchObject({ progress: 30, durationSeconds: 25 });
    await store.complete(id);
    const first = store.progressOf(id)!.completedAt;
    await store.complete(id);
    expect(store.progressOf(id)!.completedAt).toBe(first);
    expect(store.today().morning!.status).toBe('completed');
  });

  it('bookmarks toggle and persist', async () => {
    const { store } = await guest();
    const id = catalog.articles[0]!.id;
    await store.setSaved(id, true);
    await store.setSaved(id, true);
    expect(store.isSaved(id)).toBe(true);
    await store.setSaved(id, false);
    expect(store.isSaved(id)).toBe(false);
  });

  it('rejects unknown articles and empty reflections', async () => {
    const { store } = await guest();
    await expect(store.complete('nope')).rejects.toThrow();
    await expect(store.addReflection(catalog.articles[0]!.id, '   ')).rejects.toThrow(/empty/);
  });
});

describe('scheduling scenarios', () => {
  it('validates and applies delivery-time changes, rescheduling upcoming lessons', async () => {
    const { store } = await guest('2026-06-01T05:00:00Z');
    await store.ensureAssignments();
    await expect(store.updatePrefs({ morningDeliveryTime: '21:00' })).rejects.toThrow();
    await store.updatePrefs({ morningDeliveryTime: '07:15' });
    expect(store.today().morning!.scheduledFor).toBe('2026-06-01T07:15:00.000Z');
  });

  it('handles a timezone change: today is re-evaluated in the new zone', async () => {
    const { store } = await guest('2026-06-01T23:30:00Z');
    await store.ensureAssignments();
    await store.updatePrefs({ timezone: 'Asia/Karachi' }); // already June 2nd 04:30 there
    expect(store.localToday()).toBe('2026-06-02');
    expect(store.today().morning!.scheduledFor).toBe('2026-06-02T04:00:00.000Z');
  });

  it('delivers a lesson that came due while the computer slept, exactly once', async () => {
    const { store, clock: c } = await guest('2026-06-01T08:00:00Z');
    await store.ensureAssignments();
    await store.runScheduler();
    c.set('2026-06-01T09:20:00Z'); // woke up 20 minutes after the 09:00 delivery
    const due = await store.runScheduler();
    expect(due?.key).toBe('2026-06-01:morning');
    await store.markDelivery(due!.key, 'popup');
    expect(await store.markDelivery(due!.key, 'popup')).toBe(false); // duplicate prevented
    c.advance(60_000);
    expect(await store.runScheduler()).toBeNull();
  });

  it('after a restart days later, shows only the latest lesson and archives the rest', async () => {
    const { store, clock: c, storage } = await guest('2026-06-01T08:00:00Z');
    await store.ensureAssignments();
    await store.runScheduler();
    c.set('2026-06-03T19:30:00Z');
    const restarted = await CurioStore.open({
      storage,
      catalog,
      platform: 'desktop',
      now: c.now,
      logger: quiet(),
    });
    const due = await restarted.runScheduler();
    expect(due?.key).toBe('2026-06-03:evening');
    const missed = Object.entries(restarted.state.deliveries)
      .filter(([, d]) => d.outcome === 'missed')
      .map(([k]) => k)
      .sort();
    expect(missed).toEqual([
      '2026-06-01:evening',
      '2026-06-01:morning',
      '2026-06-02:evening',
      '2026-06-02:morning',
      '2026-06-03:morning',
    ]);
    expect(restarted.state.assignments['2026-06-01:morning']!.status).toBe('missed');
    // archive keeps them; no backlog is pushed into today
    expect(restarted.history().length).toBeGreaterThanOrEqual(6);
    expect(restarted.today().evening!.key).toBe('2026-06-03:evening');
  });

  it('does not deliver a lesson that was already completed', async () => {
    const { store, clock: c } = await guest('2026-06-01T08:00:00Z');
    await store.ensureAssignments();
    await store.runScheduler();
    await store.complete(store.today().morning!.articleId);
    c.set('2026-06-01T09:01:00Z');
    expect(await store.runScheduler()).toBeNull();
  });
});

describe('account sync', () => {
  async function account(
    server: FakeServer,
    nowIso = '2026-06-01T08:00:00Z',
    storage = new MemoryStorage(),
  ) {
    const c = clock(nowIso);
    const store = await CurioStore.open({
      storage,
      catalog,
      platform: 'web',
      now: c.now,
      logger: quiet(),
    });
    await store.signIn(server.userId, 'reader@example.org', server.api());
    return { store, clock: c, storage };
  }

  it('uses server-side assignments as canonical', async () => {
    const server = new FakeServer(catalog);
    const { store } = await account(server);
    await store.ensureAssignments();
    expect(store.today().morning!.articleId).toBe(
      server.readings.get('2026-06-01:morning')!.articleId,
    );
    expect(store.today().morning!.provisional).toBe(false);
  });

  it('completing on one device shows as completed on another', async () => {
    const server = new FakeServer(catalog);
    const laptop = (await account(server)).store;
    const phone = (await account(server)).store;
    await laptop.ensureAssignments();
    await phone.ensureAssignments();
    const id = laptop.today().morning!.articleId;
    expect(phone.today().morning!.articleId).toBe(id);
    await laptop.complete(id);
    await laptop.setSaved(id, true);
    await laptop.sync();
    await phone.sync();
    expect(phone.progressOf(id)!.completedAt).toBeTruthy();
    expect(phone.today().morning!.status).toBe('completed');
    expect(phone.isSaved(id)).toBe(true);
  });

  it('queues changes while offline and flushes them when back online', async () => {
    const server = new FakeServer(catalog);
    const { store } = await account(server);
    await store.ensureAssignments();
    server.online = false;
    const id = store.today().evening!.articleId;
    await store.recordProgress(id, 50, 60);
    await store.recordProgress(id, 70, 30); // coalesced with the previous op
    await store.setSaved(id, true);
    await store.addReflection(id, 'A thought written on a train.');
    const offline = await store.sync();
    expect(offline.ok).toBe(false);
    expect(store.pendingOps).toBe(3);
    expect(store.state.sync.failures).toBe(1);
    expect(store.nextSyncDelayMs()).toBeGreaterThan(0);
    server.online = true;
    const back = await store.sync();
    expect(back).toMatchObject({ ok: true, pending: 0 });
    expect(server.progress.get(id)).toMatchObject({ progress: 70, durationSeconds: 90 });
    expect(server.saved.has(id)).toBe(true);
    expect(server.reflections.size).toBe(1);
  });

  it('falls back to a provisional on-device lesson when offline, then adopts the server pick', async () => {
    const server = new FakeServer(catalog);
    server.online = false;
    const { store } = await account(server);
    await store.ensureAssignments();
    expect(store.today().morning!.provisional).toBe(true);
    server.online = true;
    await store.ensureAssignments();
    expect(store.today().morning!.provisional).toBe(false);
    expect(store.today().morning!.articleId).toBe(
      server.readings.get('2026-06-01:morning')!.articleId,
    );
  });

  it('a stale device cannot undo progress made elsewhere', async () => {
    const server = new FakeServer(catalog);
    const a = (await account(server)).store;
    const b = (await account(server)).store;
    const id = catalog.articles[3]!.id;
    await a.complete(id);
    await a.sync();
    await b.recordProgress(id, 20, 10);
    await b.sync();
    expect(server.progress.get(id)!.completedAt).toBeTruthy();
    expect(b.progressOf(id)!.progress).toBe(100);
  });

  it('unsaving on one device propagates', async () => {
    const server = new FakeServer(catalog);
    const a = (await account(server)).store;
    const b = (await account(server)).store;
    const id = catalog.articles[5]!.id;
    await a.setSaved(id, true);
    await a.sync();
    await b.sync();
    expect(b.isSaved(id)).toBe(true);
    await b.setSaved(id, false);
    await b.sync();
    await a.sync();
    expect(a.isSaved(id)).toBe(false);
  });

  it('carries guest reading history into a new account', async () => {
    const server = new FakeServer(catalog);
    const { store } = await guest();
    const id = catalog.articles[7]!.id;
    await store.complete(id);
    await store.setSaved(id, true);
    await store.signIn(server.userId, null, server.api());
    await store.sync();
    expect(server.progress.get(id)!.completedAt).toBeTruthy();
    expect(server.saved.has(id)).toBe(true);
  });

  it('syncs preference changes to the server and pulls them on other devices', async () => {
    const server = new FakeServer(catalog);
    const a = (await account(server)).store;
    const b = (await account(server)).store;
    await a.updatePrefs({ timezone: 'Europe/Berlin', eveningDeliveryTime: '20:30' });
    await a.sync();
    await b.sync();
    expect(b.state.prefs).toMatchObject({
      timezone: 'Europe/Berlin',
      eveningDeliveryTime: '20:30',
    });
  });

  it('signing out returns to a fresh guest without leaking account data', async () => {
    const server = new FakeServer(catalog);
    const { store } = await account(server);
    await store.complete(catalog.articles[0]!.id);
    await store.signOut();
    expect(store.isGuest).toBe(true);
    expect(store.completedIds()).toEqual([]);
    expect(store.pendingOps).toBe(0);
  });
});
