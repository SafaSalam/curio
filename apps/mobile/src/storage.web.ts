import { WebStorage, type StorageAdapter } from '@curio/database';

/** Web preview: the browser's localStorage stands in for SQLite. */
export async function openSqliteStorage(): Promise<StorageAdapter> {
  return new WebStorage();
}
