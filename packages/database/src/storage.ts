/** Minimal async key-value persistence implemented per platform. */
export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
}

export class MemoryStorage implements StorageAdapter {
  readonly data = new Map<string, string>();
  async getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  async removeItem(key: string) {
    this.data.delete(key);
  }
}

/** Browser localStorage (web). Falls back to memory when unavailable (private mode, SSR). */
export class WebStorage implements StorageAdapter {
  private fallback = new MemoryStorage();
  private get ls(): Storage | null {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  }
  async getItem(key: string) {
    return this.ls ? this.ls.getItem(key) : this.fallback.getItem(key);
  }
  async setItem(key: string, value: string) {
    try {
      if (this.ls) return this.ls.setItem(key, value);
    } catch {
      /* quota exceeded: keep in memory for this session */
    }
    return this.fallback.setItem(key, value);
  }
  async removeItem(key: string) {
    this.ls?.removeItem(key);
  }
}

/**
 * Adapter over any SQL engine with a `kv(key text primary key, value text)`
 * table — used with expo-sqlite (mobile) and tauri-plugin-sql (desktop).
 */
export interface SqlExecutor {
  execute(sql: string, params: unknown[]): Promise<unknown>;
  select<T>(sql: string, params: unknown[]): Promise<T[]>;
}

export const KV_SCHEMA =
  'create table if not exists kv (key text primary key not null, value text not null)';

export class SqliteStorage implements StorageAdapter {
  private ready: Promise<unknown>;
  constructor(private db: SqlExecutor) {
    this.ready = db.execute(KV_SCHEMA, []);
  }
  async getItem(key: string) {
    await this.ready;
    const rows = await this.db.select<{ value: string }>('select value from kv where key = $1', [
      key,
    ]);
    return rows[0]?.value ?? null;
  }
  async setItem(key: string, value: string) {
    await this.ready;
    await this.db.execute(
      'insert into kv (key, value) values ($1, $2) on conflict(key) do update set value = excluded.value',
      [key, value],
    );
  }
  async removeItem(key: string) {
    await this.ready;
    await this.db.execute('delete from kv where key = $1', [key]);
  }
}
