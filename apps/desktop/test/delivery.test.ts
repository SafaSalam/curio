import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Catalog } from '@curio/content';
import { CurioStore, MemoryStorage } from '@curio/database';
import { describe, expect, it, vi } from 'vitest';
import { applyPopupAction, isPopupAction } from '../src/bridge';
import { deliverDue, type DeliveryChannels } from '../src/delivery';

const require = createRequire(import.meta.url);
const catalog = JSON.parse(
  readFileSync(require.resolve('@curio/content/catalog.json'), 'utf8'),
) as Catalog;

let clock = new Date('2026-03-10T08:00:00Z');
const at = (iso: string) => (clock = new Date(iso));

async function openStore(storage = new MemoryStorage()) {
  const store = await CurioStore.open({
    storage,
    catalog,
    platform: 'desktop',
    deviceId: 'test-device',
    timezone: 'UTC',
    now: () => clock,
  });
  await store.ensureAssignments();
  return { store, storage };
}

function channels(overrides: Partial<DeliveryChannels> = {}) {
  return {
    openPopup: vi.fn(async () => true),
    notify: vi.fn(async () => true),
    ...overrides,
  } satisfies DeliveryChannels;
}

describe('desktop delivery', () => {
  it('falls back to a notification when the popup never opens', async () => {
    at('2026-03-10T09:00:10Z');
    const { store } = await openStore();
    const ch = channels({ openPopup: vi.fn(() => new Promise<boolean>(() => {})) });
    expect(await deliverDue(store, ch, clock, 20)).toEqual({
      key: '2026-03-10:morning',
      via: 'notification',
    });
    expect(ch.notify).toHaveBeenCalledTimes(1);
    expect(store.state.deliveries['2026-03-10:morning']?.outcome).toBe('failed');
  });

  it('shows nothing before the delivery time', async () => {
    at('2026-03-10T08:00:00Z');
    const { store } = await openStore();
    const ch = channels();
    expect(await deliverDue(store, ch, clock)).toBeNull();
    expect(ch.openPopup).not.toHaveBeenCalled();
  });

  it('opens exactly one popup per delivery, across ticks and restarts', async () => {
    at('2026-03-10T08:59:00Z');
    const { store, storage } = await openStore();
    const ch = channels();
    await deliverDue(store, ch, clock);
    at('2026-03-10T09:00:20Z');
    expect(await deliverDue(store, ch, clock)).toEqual({ key: '2026-03-10:morning', via: 'popup' });
    at('2026-03-10T09:00:50Z');
    expect(await deliverDue(store, ch, clock)).toBeNull();
    // Simulate an app restart on the same database.
    const { store: restarted } = await openStore(storage);
    at('2026-03-10T09:02:00Z');
    expect(await deliverDue(restarted, ch, clock)).toBeNull();
    expect(ch.openPopup).toHaveBeenCalledTimes(1);
    expect(ch.openPopup).toHaveBeenCalledWith('2026-03-10:morning');
  });

  it('falls back to a notification when the popup cannot be shown', async () => {
    at('2026-03-10T09:00:10Z');
    const { store } = await openStore();
    const ch = channels({ openPopup: vi.fn(async () => Promise.reject(new Error('no display'))) });
    const result = await deliverDue(store, ch, clock);
    expect(result).toEqual({ key: '2026-03-10:morning', via: 'notification' });
    expect(ch.notify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(ch.notify).mock.calls[0]?.[0]).toBe('Curio · Morning reading');
    // A failed popup is still never retried.
    at('2026-03-10T09:01:10Z');
    expect(await deliverDue(store, ch, clock)).toBeNull();
  });

  it('uses notifications when the lesson window is turned off', async () => {
    at('2026-03-10T18:00:00Z');
    const { store } = await openStore();
    await store.updatePrefs({ popupDelivery: false });
    const ch = channels();
    at('2026-03-10T19:00:05Z');
    expect(await deliverDue(store, ch, clock)).toEqual({
      key: '2026-03-10:evening',
      via: 'notification',
    });
    expect(ch.openPopup).not.toHaveBeenCalled();
  });

  it('after a long sleep, archives the missed lesson instead of piling up popups', async () => {
    at('2026-03-10T07:00:00Z');
    const { store } = await openStore();
    const ch = channels();
    await deliverDue(store, ch, clock);
    // Laptop sleeps through the morning and wakes in the late afternoon.
    at('2026-03-10T16:30:00Z');
    expect(await deliverDue(store, ch, clock)).toBeNull();
    expect(store.state.assignments['2026-03-10:morning']?.status).toBe('missed');
    expect(ch.openPopup).not.toHaveBeenCalled();
    // The evening lesson still arrives on time.
    at('2026-03-10T19:00:30Z');
    expect(await deliverDue(store, ch, clock)).toEqual({ key: '2026-03-10:evening', via: 'popup' });
  });

  it('delivers a lesson that came due while the machine slept, within the grace window', async () => {
    at('2026-03-10T08:30:00Z');
    const { store } = await openStore();
    const ch = channels();
    await deliverDue(store, ch, clock);
    at('2026-03-10T10:15:00Z');
    expect(await deliverDue(store, ch, clock)).toEqual({ key: '2026-03-10:morning', via: 'popup' });
  });
});

describe('popup bridge', () => {
  it('accepts only well-formed actions', () => {
    expect(isPopupAction({ type: 'complete', articleId: 'abc' })).toBe(true);
    expect(isPopupAction({ type: 'progress', articleId: 'abc', percent: 40, seconds: 12 })).toBe(
      true,
    );
    expect(isPopupAction({ type: 'complete' })).toBe(false);
    expect(isPopupAction({ type: 'drop-tables' })).toBe(false);
    expect(isPopupAction({ type: 'reflect', articleId: 'abc', text: '' })).toBe(false);
    expect(isPopupAction(null)).toBe(false);
  });

  it('applies popup actions to the main store and ignores unknown articles', async () => {
    at('2026-03-10T09:00:10Z');
    const { store } = await openStore();
    const key = '2026-03-10:morning';
    const a = store.state.assignments[key]!;
    const showMain = vi.fn(async () => {});
    await applyPopupAction(store, { type: 'opened', key }, showMain);
    await applyPopupAction(
      store,
      { type: 'progress', articleId: a.articleId, percent: 55, seconds: 30 },
      showMain,
    );
    await applyPopupAction(store, { type: 'save', articleId: a.articleId, saved: true }, showMain);
    await applyPopupAction(store, { type: 'complete', articleId: a.articleId }, showMain);
    await applyPopupAction(store, { type: 'complete', articleId: 'not-a-real-article' }, showMain);
    expect(store.state.assignments[key]?.status).toBe('completed');
    expect(store.isSaved(a.articleId)).toBe(true);
    expect(store.completedIds()).toEqual([a.articleId]);
    const slug = store.index.byId.get(a.articleId)!.slug;
    await applyPopupAction(store, { type: 'open-in-main', slug }, showMain);
    await applyPopupAction(store, { type: 'open-in-main', slug: '../../etc' }, showMain);
    expect(showMain).toHaveBeenCalledTimes(1);
    expect(showMain).toHaveBeenCalledWith(`#/read/${slug}`);
  });
});
