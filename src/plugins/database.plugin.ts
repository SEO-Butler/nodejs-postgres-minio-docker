/**
 * Database Plugin for Fastify
 *
 * Decorates the Fastify instance with database access through Kysely
 * and the underlying pg Pool. Handles connection initialization on
 * startup and graceful cleanup on shutdown.
 *
 * @example
 * import databasePlugin from './plugins/database.plugin.js';
 *
 * await fastify.register(databasePlugin);
 *
 * // Now available on the fastify instance:
 * const files = await fastify.db.selectFrom('files').selectAll().execute();
 * const health = await fastify.checkDatabaseHealth();
 */

import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import {
  initializeDatabase,
  getDatabase,
  getPool,
  closeDatabase,
  checkDatabaseHealth as dbHealthCheck,
} from '../db/index.js';
import { DatabaseError } from '../utils/errors.js';

const databasePlugin: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  fastify.log.info('Initializing database plugin...');

  try {
    // Initialize the database connection with retry logic
    await initializeDatabase();

    // Get the initialized instances
    const db = getDatabase();
    const pool = getPool();

    // Decorate fastify instance with database access
    fastify.decorate('db', db);
    fastify.decorate('pool', pool);

    // Decorate with health check helper that returns simplified health status
    fastify.decorate('checkDatabaseHealth', async () => {
      const health = await dbHealthCheck();
      return {
        healthy: health.connected,
        latencyMs: health.latencyMs,
      };
    });

    fastify.log.info('Database plugin initialized successfully');

    // Register cleanup hook for graceful shutdown
    fastify.addHook('onClose', async (instance) => {
      instance.log.info('Closing database connections...');
      try {
        await closeDatabase();
        instance.log.info('Database connections closed');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        instance.log.error({ error: message }, 'Error closing database connections');
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    fastify.log.error({ error: message }, 'Failed to initialize database plugin');
    throw new DatabaseError(`Database initialization failed: ${message}`, {
      originalError: message,
    });
  }
};

export default fp(databasePlugin, {
  name: 'database',
});
