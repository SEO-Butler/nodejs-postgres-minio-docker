/**
 * Database Client Export
 *
 * Central export point for database functionality.
 * Import from here rather than individual modules for cleaner imports.
 *
 * @example
 * ```typescript
 * import { db, initializeDatabase, closeDatabase } from './db/index.js';
 *
 * // During startup
 * await initializeDatabase();
 *
 * // Use the type-safe query builder
 * const files = await db.selectFrom('files').selectAll().execute();
 *
 * // During shutdown
 * await closeDatabase();
 * ```
 */

export {
  initializeDatabase,
  getDatabase,
  getPool,
  closeDatabase,
  checkDatabaseHealth,
} from './connection.js';

export type {
  Database,
  FilesTable,
  ResourcesTable,
  ResourceFilesTable,
  NewFile,
  FileUpdate,
  NewResource,
  ResourceUpdate,
  NewResourceFile,
} from './types.js';

// Re-export common Kysely types for convenience
export type { Kysely, Transaction, SelectQueryBuilder } from 'kysely';

/**
 * Convenience getter for the database instance.
 * Throws if database is not initialized.
 *
 * @example
 * ```typescript
 * import { db } from './db/index.js';
 *
 * const users = await db.selectFrom('users').selectAll().execute();
 * ```
 */
import { getDatabase } from './connection.js';
import type { Database } from './types.js';
import type { Kysely } from 'kysely';

/**
 * Proxy that lazily accesses the database instance.
 * This allows importing `db` before initialization while
 * ensuring proper error messages if used prematurely.
 */
export const db: Kysely<Database> = new Proxy({} as Kysely<Database>, {
  get(_target, prop) {
    const instance = getDatabase();
    const value = instance[prop as keyof Kysely<Database>];
    if (typeof value === 'function') {
      return value.bind(instance);
    }
    return value;
  },
});
