/**
 * Fastify Type Augmentations
 *
 * Extends the Fastify instance interface with custom decorators
 * for database and storage access. This enables type-safe access
 * to these services throughout the application.
 */

import type { Kysely } from 'kysely';
import type { Pool } from 'pg';
import type { Database } from '../db/types.js';
import type {
  generateStorageKey,
  uploadFile,
  downloadFile,
  deleteFile,
  getPresignedUrl,
  headObject,
} from '../storage/operations.js';

declare module 'fastify' {
  interface FastifyInstance {
    /**
     * Kysely database instance for type-safe SQL queries.
     * Initialized by the database plugin during startup.
     *
     * @example
     * const files = await fastify.db.selectFrom('files').selectAll().execute();
     */
    db: Kysely<Database>;

    /**
     * Raw PostgreSQL connection pool for cases where Kysely
     * doesn't provide the needed functionality.
     *
     * @example
     * const result = await fastify.pool.query('SELECT NOW()');
     */
    pool: Pool;

    /**
     * Storage operations for MinIO/S3-compatible object storage.
     * Provides type-safe access to all storage operations.
     *
     * @example
     * const key = fastify.storage.generateStorageKey('document.pdf');
     * await fastify.storage.uploadFile({ bucket: 'uploads', key, body, contentType });
     */
    storage: {
      generateStorageKey: typeof generateStorageKey;
      uploadFile: typeof uploadFile;
      downloadFile: typeof downloadFile;
      deleteFile: typeof deleteFile;
      getPresignedUrl: typeof getPresignedUrl;
      headObject: typeof headObject;
    };

    /**
     * Health check for database connectivity.
     * Returns healthy status and latency measurement.
     *
     * @example
     * const health = await fastify.checkDatabaseHealth();
     * if (!health.healthy) {
     *   fastify.log.error('Database unhealthy');
     * }
     */
    checkDatabaseHealth: () => Promise<{ healthy: boolean; latencyMs: number }>;

    /**
     * Health check for storage (MinIO) connectivity.
     * Returns healthy status and latency measurement.
     *
     * @example
     * const health = await fastify.checkStorageHealth();
     * if (!health.healthy) {
     *   fastify.log.error('Storage unhealthy');
     * }
     */
    checkStorageHealth: () => Promise<{ healthy: boolean; latencyMs: number }>;
  }
}
