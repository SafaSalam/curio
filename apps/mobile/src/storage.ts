import { SqliteStorage, type StorageAdapter } from '@curio/database';
import * as SQLite from 'expo-sqlite';
import { toQuestionMarks } from './storage-sql';

type Bindable = string | number | null;

/** Offline cache: the whole app state lives in one SQLite key-value table. */
export async function openSqliteStorage(): Promise<StorageAdapter> {
  const db = await SQLite.openDatabaseAsync('curio.db');
  await db.execAsync('PRAGMA journal_mode = WAL;');
  return new SqliteStorage({
    execute: (sql, params) => db.runAsync(toQuestionMarks(sql), params as Bindable[]),
    select: <T>(sql: string, params: unknown[]) =>
      db.getAllAsync<T>(toQuestionMarks(sql), params as Bindable[]),
  });
}
