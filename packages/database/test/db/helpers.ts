import pg from 'pg';

export const DB_URL = process.env.CURIO_TEST_DATABASE_URL;

export async function connect(): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  return c;
}

/** Run `fn` inside a transaction impersonating a Supabase role (and user). Always rolled back. */
export async function as<T>(
  c: pg.Client,
  role: 'anon' | 'authenticated',
  userId: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await c.query('begin');
  try {
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
    await c.query(`set local role ${role}`);
    return await fn();
  } finally {
    await c.query('rollback');
  }
}

/** Run as the same role but commit (for multi-step scenarios). */
export async function asCommitted<T>(
  c: pg.Client,
  userId: string,
  fn: () => Promise<T>,
): Promise<T> {
  await c.query('begin');
  try {
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await c.query('set local role authenticated');
    const r = await fn();
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  }
}

export async function createUser(
  c: pg.Client,
  email: string,
  meta: Record<string, unknown> = {},
): Promise<string> {
  const r = await c.query<{ id: string }>(
    'insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id',
    [email, meta],
  );
  return r.rows[0]!.id;
}
