import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { asCommitted, connect, createUser, DB_URL } from './helpers';

const USER_TABLES = [
  'profiles',
  'daily_readings',
  'reading_progress',
  'saved_articles',
  'reflections',
  'devices',
  'delivery_events',
] as const;

/** What the delete-account Edge Function relies on: removing the auth user removes all of their data. */
describe.skipIf(!DB_URL)('database: account deletion', () => {
  let c: pg.Client;
  let carol: string;
  let dave: string;

  beforeAll(async () => {
    c = await connect();
    carol = await createUser(c, `carol-${Date.now()}@example.test`);
    dave = await createUser(c, `dave-${Date.now()}@example.test`);
    for (const id of [carol, dave]) {
      await asCommitted(c, id, async () => {
        const [first] = (
          await c.query<{ article_id: string }>(
            'select article_id from public.assign_daily_readings(null, 1)',
          )
        ).rows;
        await c.query(
          'insert into public.reading_progress (user_id, article_id, progress_percentage) values ($1, $2, 40)',
          [id, first!.article_id],
        );
        await c.query('insert into public.saved_articles (user_id, article_id) values ($1, $2)', [
          id,
          first!.article_id,
        ]);
        await c.query(
          'insert into public.reflections (user_id, article_id, response) values ($1, $2, $3)',
          [id, first!.article_id, 'A thought'],
        );
        await c.query(
          `insert into public.devices (id, user_id, platform) values (gen_random_uuid(), $1, 'web')`,
          [id],
        );
      });
    }
  });
  afterAll(async () => {
    await c.query('delete from auth.users where id = any($1)', [[carol, dave]]);
    await c.end();
  });

  const count = async (table: string, id: string) =>
    Number(
      (
        await c.query(
          `select count(*) from public.${table} where ${table === 'profiles' ? 'id' : 'user_id'} = $1`,
          [id],
        )
      ).rows[0].count,
    );

  it('removes every row belonging to the deleted user and nobody else', async () => {
    expect(await count('reading_progress', carol)).toBe(1);
    await c.query('delete from auth.users where id = $1', [carol]);
    for (const table of USER_TABLES) expect(await count(table, carol), table).toBe(0);
    expect(await count('profiles', dave)).toBe(1);
    expect(await count('saved_articles', dave)).toBe(1);
    expect(await count('reflections', dave)).toBe(1);
  });
});
