/**
 * PostgreSQL Connection Pool with Kysely
 *
 * Establishes and manages the database connection pool using pg and Kysely.
 * Supports both TCP and Unix socket connections, with retry logic for
 * container startup scenarios where the database may not be immediately ready.
 */

import pg from 'pg';
import type { Pool as PoolType, PoolConfig } from 'pg';
import { Kysely, PostgresDialect } from 'kysely';

const { Pool } = pg;
import { databaseConfig, isUnixSocketConnection, getConnectionInfo } from '../config/database.js';
import { logger } from '../utils/logger.js';
import type { Database } from './types.js';

/** Connection pool configuration optimized for container environments */
const POOL_CONFIG = {
  /** Maximum connections in the pool */
  max: 20,
  /** Close idle connections after 30 seconds */
  idleTimeoutMillis: 30000,
  /** Fail connection attempts after 5 seconds */
  connectionTimeoutMillis: 5000,
} as const;

/** Retry configuration for initial connection */
const RETRY_CONFIG = {
  /** Maximum number of connection attempts */
  maxAttempts: 10,
  /** Initial delay between retries (doubles each attempt) */
  initialDelayMs: 1000,
  /** Maximum delay between retries */
  maxDelayMs: 30000,
} as const;

let pool: PoolType | null = null;
let db: Kysely<Database> | null = null;

/**
 * Creates the pg Pool configuration based on database config.
 * Handles Unix socket connections differently from TCP connections.
 */
function createPoolConfig(): PoolConfig {
  const baseConfig: PoolConfig = {
    user: databaseConfig.user,
    password: databaseConfig.password,
    database: databaseConfig.name,
    max: POOL_CONFIG.max,
    idleTimeoutMillis: POOL_CONFIG.idleTimeoutMillis,
    connectionTimeoutMillis: POOL_CONFIG.connectionTimeoutMillis,
  };

  if (isUnixSocketConnection()) {
    // Unix socket connection - use host as the socket directory
    return {
      ...baseConfig,
      host: databaseConfig.socketPath,
    };
  }

  // TCP connection
  return {
    ...baseConfig,
    host: databaseConfig.host,
    port: databaseConfig.port,
  };
}

/**
 * Delays execution for the specified duration.
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calculates the delay for the current retry attempt using exponential backoff.
 */
function getRetryDelay(attempt: number): number {
  const exponentialDelay = RETRY_CONFIG.initialDelayMs * Math.pow(2, attempt - 1);
  return Math.min(exponentialDelay, RETRY_CONFIG.maxDelayMs);
}

/**
 * Attempts to connect to the database with retry logic.
 * This is essential for container environments where PostgreSQL
 * may take time to initialize.
 */
async function connectWithRetry(): Promise<PoolType> {
  const poolConfig = createPoolConfig();
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= RETRY_CONFIG.maxAttempts; attempt++) {
    const attemptPool = new Pool(poolConfig);

    try {
      // Test the connection with a simple query
      const client = await attemptPool.connect();
      await client.query('SELECT 1');
      client.release();

      logger.info(
        { connection: getConnectionInfo(), attempt },
        'Database connection established'
      );

      return attemptPool;
    } catch (error) {
      lastError = error as Error;
      await attemptPool.end().catch(() => {
        // Ignore cleanup errors
      });

      if (attempt < RETRY_CONFIG.maxAttempts) {
        const retryDelay = getRetryDelay(attempt);
        logger.warn(
          {
            attempt,
            maxAttempts: RETRY_CONFIG.maxAttempts,
            retryDelayMs: retryDelay,
            error: lastError.message,
          },
          'Database connection failed, retrying...'
        );
        await delay(retryDelay);
      }
    }
  }

  logger.error(
    { error: lastError?.message, maxAttempts: RETRY_CONFIG.maxAttempts },
    'Failed to connect to database after all retry attempts'
  );

  throw new Error(
    `Failed to connect to database after ${RETRY_CONFIG.maxAttempts} attempts: ${lastError?.message}`
  );
}

/**
 * Initializes the database connection pool and Kysely instance.
 * Should be called once during application startup.
 *
 * @throws Error if connection cannot be established after retries
 */
export async function initializeDatabase(): Promise<Kysely<Database>> {
  if (db) {
    logger.debug('Database already initialized, returning existing instance');
    return db;
  }

  logger.info({ connection: getConnectionInfo() }, 'Initializing database connection...');

  pool = await connectWithRetry();

  // Set up error handler for unexpected pool errors
  pool.on('error', (err: Error) => {
    logger.error({ error: err.message }, 'Unexpected database pool error');
  });

  // Set up connection event logging in development
  if (process.env.NODE_ENV === 'development') {
    pool.on('connect', () => {
      logger.debug('New client connected to pool');
    });

    pool.on('remove', () => {
      logger.debug('Client removed from pool');
    });
  }

  db = new Kysely<Database>({
    dialect: new PostgresDialect({
      pool,
    }),
  });

  return db;
}

/**
 * Returns the Kysely database instance.
 * Throws if called before initialization.
 */
export function getDatabase(): Kysely<Database> {
  if (!db) {
    throw new Error(
      'Database not initialized. Call initializeDatabase() first.'
    );
  }
  return db;
}

/**
 * Returns the underlying pg Pool instance.
 * Useful for raw queries or direct pool access when needed.
 */
export function getPool(): PoolType {
  if (!pool) {
    throw new Error(
      'Database pool not initialized. Call initializeDatabase() first.'
    );
  }
  return pool;
}

/**
 * Gracefully closes database connections.
 * Should be called during application shutdown.
 */
export async function closeDatabase(): Promise<void> {
  if (db) {
    await db.destroy();
    db = null;
    pool = null;
    logger.info('Database connection closed');
  }
}

/**
 * Health check - verifies the database connection is working.
 * Returns connection statistics for monitoring.
 */
export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  latencyMs: number;
  poolStats: {
    total: number;
    idle: number;
    waiting: number;
  };
}> {
  if (!pool || !db) {
    return {
      connected: false,
      latencyMs: -1,
      poolStats: { total: 0, idle: 0, waiting: 0 },
    };
  }

  const start = Date.now();

  try {
    await db.selectFrom('files').select('id').limit(1).execute().catch(() => {
      // Table may not exist yet, try a simpler query
    });
    await pool.query('SELECT 1');

    return {
      connected: true,
      latencyMs: Date.now() - start,
      poolStats: {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
      },
    };
  } catch {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      poolStats: {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
      },
    };
  }
}
