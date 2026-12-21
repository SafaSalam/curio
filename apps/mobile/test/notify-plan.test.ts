import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { CatalogIndex, type Catalog } from '@curio/content';
import { CurioStore, MemoryStorage } from '@curio/database';
import { describe, expect, it } from 'vitest';
import { planNotifications, slugFromUrl } from '../src/notify-plan';
import { toQuestionMarks } from '../src/storage-sql';
import { scheduleProblem } from '../src/schedule-rules';

const require = createRequire(import.meta.url);
const catalog = JSON.parse(
  readFileSync(require.resolve('@curio/content/catalog.json'), 'utf8'),
) as Catalog;
const index = new CatalogIndex(catalog);

let clock = new Date('2026-03-10T06:00:00Z');
async function open(timezone = 'Asia/Karachi') {
  const store = await CurioStore.open({
    storage: new MemoryStorage(),
    catalog,
    platform: 'android',
    deviceId: 'phone',
    timezone,
    now: () => clock,
  });
  await store.ensureAssignments();
  return store;
}

describe('mobile notification plan', () => {
  it('schedules one notification per upcoming lesson with branding, headline, teaser and read time', async () => {
    clock = new Date('2026-03-10T02:00:00Z'); // 07:00 in Karachi
    const store = await open();
    const plan = planNotifications(store.state, index, clock);
    expect(plan.map((p) => p.key)).toEqual([
      '2026-03-10:morning',
      '2026-03-10:evening',
      '2026-03-11:morning',
      '2026-03-11:evening',
      '2026-03-12:morning',
      '2026-03-12:evening',
    ]);
    const first = plan[0]!;
    expect(first.at.toISOString()).toBe('2026-03-10T04:00:00.000Z'); // 09:00 PKT
    expect(first.title).toBe('Curio · Morning reading');
    const article = index.byId.get(store.state.assignments['2026-03-10:morning']!.articleId)!;
    expect(first.body).toContain(article.title);
    expect(first.body).toContain(article.teaser);
    expect(first.subtitle).toMatch(/^\d+ min read · /);
    expect(first.url).toBe(`curio://read/${article.slug}`);
  });

  it('drops past, completed and already-delivered lessons', async () => {
    clock = new Date('2026-03-10T05:00:00Z'); // 10:00 PKT, morning has passed
    const store = await open();
    const evening = store.state.assignments['2026-03-10:evening']!;
    await store.complete(evening.articleId);
    await store.markDelivery('2026-03-11:morning', 'notification');
    const keys = planNotifications(store.state, index, clock).map((p) => p.key);
    expect(keys).not.toContain('2026-03-10:morning');
    expect(keys).not.toContain('2026-03-10:evening');
    expect(keys).not.toContain('2026-03-11:morning');
    expect(keys).toContain('2026-03-11:evening');
  });

  it('moves notifications when the schedule or timezone changes', async () => {
    clock = new Date('2026-03-10T02:00:00Z');
    const store = await open();
    await store.updatePrefs({ morningDeliveryTime: '07:30', timezone: 'Europe/London' });
    const plan = planNotifications(store.state, index, clock);
    expect(plan[0]!.key).toBe('2026-03-10:morning');
    expect(plan[0]!.at.toISOString()).toBe('2026-03-10T07:30:00.000Z');
  });

  it('only follows deep links to lessons', () => {
    expect(slugFromUrl('curio://read/dunbars-number')).toBe('dunbars-number');
    expect(slugFromUrl('curio://read/../../etc')).toBeNull();
    expect(slugFromUrl('https://evil.example/read/x')).toBeNull();
    expect(slugFromUrl(42)).toBeNull();
  });
});

describe('mobile helpers', () => {
  it('converts numbered SQL placeholders for expo-sqlite', () => {
    expect(
      toQuestionMarks(
        'insert into kv (key, value) values ($1, $2) on conflict (key) do update set value = $2',
      ),
    ).toBe(
      'insert into kv (key, value) values (?1, ?2) on conflict (key) do update set value = ?2',
    );
  });

  it('validates the delivery schedule', () => {
    expect(
      scheduleProblem({
        morningDeliveryTime: '09:00',
        eveningDeliveryTime: '19:00',
        timezone: 'UTC',
      }),
    ).toBeNull();
    expect(
      scheduleProblem({
        morningDeliveryTime: '9am',
        eveningDeliveryTime: '19:00',
        timezone: 'UTC',
      }),
    ).toMatch(/Morning/);
    expect(
      scheduleProblem({
        morningDeliveryTime: '20:00',
        eveningDeliveryTime: '19:00',
        timezone: 'UTC',
      }),
    ).toMatch(/before/);
    expect(
      scheduleProblem({
        morningDeliveryTime: '09:00',
        eveningDeliveryTime: '19:00',
        timezone: 'Mars/Olympus',
      }),
    ).toMatch(/timezone/);
  });
});
