import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { as, asCommitted, connect, createUser, DB_URL } from './helpers';

/**
 * Runs against a real Postgres with all migrations + seed applied
 * (see scripts/test-db.sh). Skipped when CURIO_TEST_DATABASE_URL is unset.
 */
describe.skipIf(!DB_URL)('database: schema, RLS and assignment', () => {
  let c: pg.Client;
  let alice: string;
  let bob: string;

  beforeAll(async () => {
    c = await connect();
    const suffix = Date.now();
    alice = await createUser(c, `alice-${suffix}@example.test`, {
      display_name: 'Alice',
      timezone: 'Asia/Karachi',
    });
    bob = await createUser(c, `bob-${suffix}@example.test`, { timezone: 'Not/AZone' });
  });
  afterAll(async () => {
    await c.query('delete from auth.users where id = any($1)', [[alice, bob]]);
    await c.end();
  });

  describe('profiles', () => {
    it('are created automatically with defaults and a validated timezone', async () => {
      const r = await c.query(
        'select * from public.profiles where id = any($1) order by display_name nulls last',
        [[alice, bob]],
      );
      const a = r.rows.find((x) => x.id === alice);
      const b = r.rows.find((x) => x.id === bob);
      expect(a).toMatchObject({
        display_name: 'Alice',
        timezone: 'Asia/Karachi',
        morning_delivery_time: '09:00:00',
        evening_delivery_time: '19:00:00',
      });
      expect(b.timezone).toBe('UTC'); // invalid zone falls back
    });

    it('reject invalid timezones and morning-after-evening schedules', async () => {
      await expect(
        c.query(`update public.profiles set timezone = 'Mars/Base' where id = $1`, [alice]),
      ).rejects.toThrow();
      await expect(
        c.query(`update public.profiles set morning_delivery_time = '20:00' where id = $1`, [
          alice,
        ]),
      ).rejects.toThrow(/morning_before_evening/);
    });

    it('are private to their owner', async () => {
      const rows = await as(
        c,
        'authenticated',
        alice,
        async () => (await c.query('select id from public.profiles')).rows,
      );
      expect(rows.map((r) => r.id)).toEqual([alice]);
      // Supabase grants anon table access by default and relies on RLS; our stub grants nothing.
      // Either way anon must never see a profile.
      await c.query('grant select on public.profiles to anon');
      const anonRows = await as(
        c,
        'anon',
        null,
        async () => (await c.query('select id from public.profiles')).rows,
      );
      await c.query('revoke select on public.profiles from anon');
      expect(anonRows).toEqual([]);
    });

    it('cannot be updated by another user', async () => {
      const n = await as(
        c,
        'authenticated',
        bob,
        async () =>
          (
            await c.query(`update public.profiles set display_name = 'hacked' where id = $1`, [
              alice,
            ])
          ).rowCount,
      );
      expect(n).toBe(0);
    });
  });

  describe('content', () => {
    it('is seeded with at least 50 approved articles across all domains', async () => {
      const r = await c.query(`
        select count(*)::int as n, count(distinct topic_id)::int as domains
        from public.articles where editorial_status = 'approved'`);
      expect(r.rows[0].n).toBeGreaterThanOrEqual(50);
      expect(r.rows[0].domains).toBe(13);
    });

    it('exposes approved articles to anonymous readers but hides drafts', async () => {
      await c.query('begin');
      try {
        await c.query(
          `update public.articles set editorial_status = 'draft' where slug = 'the-great-stink'`,
        );
        await c.query(`set local role anon`);
        const r = await c.query(
          `select slug from public.articles where slug in ('the-great-stink', 'the-library-that-refused-to-burn')`,
        );
        expect(r.rows.map((x) => x.slug)).toEqual(['the-library-that-refused-to-burn']);
        const src = await c.query(
          `select count(*)::int n from public.article_sources s join public.articles a on a.id = s.article_id where a.slug = 'the-great-stink'`,
        );
        expect(src.rows[0].n).toBe(0);
      } finally {
        await c.query('rollback');
      }
    });

    it('cannot be modified by clients', async () => {
      await expect(
        as(c, 'authenticated', alice, () => c.query(`update public.articles set title = 'x'`)),
      ).rejects.toThrow(/permission denied/);
      await expect(
        as(c, 'anon', null, () => c.query(`delete from public.articles`)),
      ).rejects.toThrow(/permission denied/);
    });
  });

  describe('assign_daily_readings', () => {
    it('requires authentication', async () => {
      await expect(
        as(c, 'anon', null, () => c.query('select * from public.assign_daily_readings()')),
      ).rejects.toThrow(/permission denied/);
    });

    it('assigns exactly one morning and one evening lesson per day, in different domains', async () => {
      const rows = await as(
        c,
        'authenticated',
        alice,
        async () =>
          (
            await c.query(
              `select d.*, a.topic_id from public.assign_daily_readings(null, 3) d join public.articles a on a.id = d.article_id`,
            )
          ).rows,
      );
      expect(rows).toHaveLength(6);
      const byDay = new Map<string, typeof rows>();
      for (const r of rows)
        byDay.set(String(r.local_date), [...(byDay.get(String(r.local_date)) ?? []), r]);
      for (const day of byDay.values()) {
        expect(day.map((d) => d.slot).sort()).toEqual(['evening', 'morning']);
        expect(day[0].topic_id).not.toBe(day[1].topic_id);
      }
      expect(new Set(rows.map((r) => r.article_id)).size).toBe(6);
    });

    it('stores canonical UTC instants for the local delivery times', async () => {
      const rows = await as(
        c,
        'authenticated',
        alice,
        async () =>
          (
            await c.query(
              `select slot, local_date, scheduled_for from public.assign_daily_readings(null, 1)`,
            )
          ).rows,
      );
      for (const r of rows) {
        const expectedHourUtc = r.slot === 'morning' ? 4 : 14; // Karachi is UTC+5
        expect(new Date(r.scheduled_for).getUTCHours()).toBe(expectedHourUtc);
      }
    });

    it('is idempotent: requesting the same day twice returns the same lessons', async () => {
      await asCommitted(c, bob, () =>
        c.query('select * from public.assign_daily_readings(null, 2)'),
      );
      const first = (
        await c.query(
          'select id, article_id from public.daily_readings where user_id = $1 order by id',
          [bob],
        )
      ).rows;
      await asCommitted(c, bob, () =>
        c.query('select * from public.assign_daily_readings(null, 2)'),
      );
      await asCommitted(c, bob, () =>
        c.query('select * from public.assign_daily_readings(null, 1)'),
      );
      const again = (
        await c.query(
          'select id, article_id from public.daily_readings where user_id = $1 order by id',
          [bob],
        )
      ).rows;
      expect(again).toEqual(first);
      expect(first).toHaveLength(4);
    });

    it('rejects a duplicate article/slot at the database level', async () => {
      const existing = (
        await c.query('select * from public.daily_readings where user_id = $1 limit 1', [bob])
      ).rows[0];
      await expect(
        c.query(
          `insert into public.daily_readings (user_id, article_id, local_date, slot, scheduled_for) values ($1, $2, $3, $4, now())`,
          [bob, existing.article_id, existing.local_date, existing.slot],
        ),
      ).rejects.toThrow(/duplicate key/);
      // same article on a different day without the rerun flag is also refused
      await expect(
        c.query(
          `insert into public.daily_readings (user_id, article_id, local_date, slot, scheduled_for) values ($1, $2, $3::date + 30, 'morning', now())`,
          [bob, existing.article_id, existing.local_date],
        ),
      ).rejects.toThrow(/daily_readings_no_repeat/);
    });

    it('skips articles the user already completed', async () => {
      const done = (
        await c.query(
          `select id from public.articles where editorial_status = 'approved' order by slug limit 45`,
        )
      ).rows.map((r) => r.id);
      await c.query('begin');
      try {
        for (const id of done) {
          await c.query(
            `insert into public.reading_progress (user_id, article_id, progress_percentage, completed_at) values ($1, $2, 100, now())`,
            [alice, id],
          );
        }
        await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [alice]);
        await c.query('set local role authenticated');
        const rows = (await c.query('select article_id from public.assign_daily_readings(null, 2)'))
          .rows;
        for (const r of rows) expect(done).not.toContain(r.article_id);
      } finally {
        await c.query('rollback');
      }
    });

    it('resurfaces old articles once the whole library is used up', async () => {
      await c.query('begin');
      try {
        const all = (
          await c.query(`select id from public.articles where editorial_status = 'approved'`)
        ).rows.map((r) => r.id);
        for (const id of all) {
          await c.query(
            `insert into public.reading_progress (user_id, article_id, completed_at) values ($1, $2, now())`,
            [alice, id],
          );
        }
        await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [alice]);
        await c.query('set local role authenticated');
        const rows = (
          await c.query('select article_id, is_rerun from public.assign_daily_readings(null, 1)')
        ).rows;
        expect(rows).toHaveLength(2);
        expect(rows.every((r) => r.is_rerun)).toBe(true);
        expect(rows[0].article_id).not.toBe(rows[1].article_id);
      } finally {
        await c.query('rollback');
      }
    });

    it('reschedules upcoming deliveries when timezone or times change', async () => {
      await c.query('begin');
      try {
        await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [bob]);
        await c.query('set local role authenticated');
        await c.query(
          `update public.profiles set timezone = 'America/New_York', morning_delivery_time = '07:30' where id = $1`,
          [bob],
        );
        const rows = (
          await c.query(
            `select slot, local_date, scheduled_for, public.slot_instant(local_date, '07:30', 'America/New_York') as expected from public.daily_readings where user_id = $1 and slot = 'morning'`,
            [bob],
          )
        ).rows;
        expect(rows.length).toBeGreaterThan(0);
        for (const r of rows)
          expect(new Date(r.scheduled_for).toISOString()).toBe(new Date(r.expected).toISOString());
      } finally {
        await c.query('rollback');
      }
    });

    it('lets users see only their own readings and change only the status', async () => {
      const seen = await as(
        c,
        'authenticated',
        alice,
        async () => (await c.query('select user_id from public.daily_readings')).rows,
      );
      expect(seen.every((r) => r.user_id === alice)).toBe(true);
      await expect(
        as(c, 'authenticated', bob, () =>
          c.query(`update public.daily_readings set article_id = article_id`),
        ),
      ).rejects.toThrow(/permission denied/);
      const n = await as(
        c,
        'authenticated',
        bob,
        async () =>
          (
            await c.query(`update public.daily_readings set status = 'opened' where user_id = $1`, [
              bob,
            ])
          ).rowCount,
      );
      expect(n).toBe(4);
    });
  });

  describe('reading progress (cross-device sync)', () => {
    it('merges concurrent updates: progress only grows, the first completion wins', async () => {
      const article = (
        await c.query(`select id from public.articles where slug = 'the-great-stink'`)
      ).rows[0].id;
      await as(c, 'authenticated', alice, async () => {
        await c.query(
          `insert into public.reading_progress (user_id, article_id, progress_percentage, reading_duration_seconds) values ($1, $2, 60, 90)`,
          [alice, article],
        );
        // a stale device reports lower progress
        await c.query(
          `update public.reading_progress set progress_percentage = 20, reading_duration_seconds = 30 where user_id = $1 and article_id = $2`,
          [alice, article],
        );
        let r = (
          await c.query(
            `select * from public.reading_progress where user_id = $1 and article_id = $2`,
            [alice, article],
          )
        ).rows[0];
        expect(Number(r.progress_percentage)).toBe(60);
        expect(r.reading_duration_seconds).toBe(90);
        // device A completes; device B later completes again with a later timestamp
        await c.query(
          `update public.reading_progress set completed_at = '2026-06-01T10:00:00Z' where user_id = $1 and article_id = $2`,
          [alice, article],
        );
        await c.query(
          `update public.reading_progress set completed_at = '2026-06-01T12:00:00Z', progress_percentage = 10 where user_id = $1 and article_id = $2`,
          [alice, article],
        );
        r = (
          await c.query(
            `select * from public.reading_progress where user_id = $1 and article_id = $2`,
            [alice, article],
          )
        ).rows[0];
        expect(new Date(r.completed_at).toISOString()).toBe('2026-06-01T10:00:00.000Z');
        expect(Number(r.progress_percentage)).toBe(100);
        // un-completing from a stale device is impossible
        await c.query(
          `update public.reading_progress set completed_at = null where user_id = $1 and article_id = $2`,
          [alice, article],
        );
        r = (
          await c.query(
            `select completed_at from public.reading_progress where user_id = $1 and article_id = $2`,
            [alice, article],
          )
        ).rows[0];
        expect(r.completed_at).not.toBeNull();
      });
    });

    it('marks the matching daily reading completed', async () => {
      await c.query('begin');
      try {
        const reading = (
          await c.query('select * from public.daily_readings where user_id = $1 limit 1', [bob])
        ).rows[0];
        await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [bob]);
        await c.query('set local role authenticated');
        await c.query(
          `insert into public.reading_progress (user_id, article_id, completed_at) values ($1, $2, now())`,
          [bob, reading.article_id],
        );
        const r = (
          await c.query('select status from public.daily_readings where id = $1', [reading.id])
        ).rows[0];
        expect(r.status).toBe('completed');
      } finally {
        await c.query('rollback');
      }
    });

    it('cannot be written for another user', async () => {
      const article = (await c.query(`select id from public.articles limit 1`)).rows[0].id;
      await expect(
        as(c, 'authenticated', bob, () =>
          c.query(`insert into public.reading_progress (user_id, article_id) values ($1, $2)`, [
            alice,
            article,
          ]),
        ),
      ).rejects.toThrow(/row-level security/);
    });
  });

  describe('saved articles, reflections, devices', () => {
    it('saving the same article twice is rejected (bookmark uniqueness)', async () => {
      const article = (await c.query(`select id from public.articles limit 1`)).rows[0].id;
      await as(c, 'authenticated', alice, async () => {
        await c.query(`insert into public.saved_articles (user_id, article_id) values ($1, $2)`, [
          alice,
          article,
        ]);
        const again = await c.query(
          `insert into public.saved_articles (user_id, article_id) values ($1, $2) on conflict (user_id, article_id) do nothing`,
          [alice, article],
        );
        expect(again.rowCount).toBe(0);
      });
    });

    it('keeps reflections and devices private', async () => {
      const article = (await c.query(`select id from public.articles limit 1`)).rows[0].id;
      await c.query(
        `insert into public.reflections (user_id, article_id, response) values ($1, $2, 'private thought')`,
        [alice, article],
      );
      await c.query(
        `insert into public.devices (id, user_id, platform) values (gen_random_uuid(), $1, 'desktop')`,
        [alice],
      );
      const seenByBob = await as(c, 'authenticated', bob, async () => ({
        reflections: (await c.query('select * from public.reflections')).rows.length,
        devices: (await c.query('select * from public.devices')).rows.length,
      }));
      expect(seenByBob).toEqual({ reflections: 0, devices: 0 });
      const seenByAlice = await as(
        c,
        'authenticated',
        alice,
        async () => (await c.query('select * from public.reflections')).rows.length,
      );
      expect(seenByAlice).toBe(1);
    });

    it('validates reflection length', async () => {
      const article = (await c.query(`select id from public.articles limit 1`)).rows[0].id;
      await expect(
        as(c, 'authenticated', alice, () =>
          c.query(
            `insert into public.reflections (user_id, article_id, response) values ($1, $2, '')`,
            [alice, article],
          ),
        ),
      ).rejects.toThrow(/check constraint/);
    });
  });
});
