/**
 * Database Migration Runner
 *
 * Uses Kysely's built-in Migrator with FileMigrationProvider.
 * Can be run directly via: npm run migrate
 *
 * Usage:
 *   npm run migrate          - Run all pending migrations
 *   npm run migrate -- down  - Rollback the last migration
 *   npm run migrate -- latest - Run all pending migrations (default)
 */

import { promises as fs } from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { Migrator, FileMigrationProvider, MigrationResultSet } from 'kysely';
import { initializeDatabase, closeDatabase, getDatabase } from '../connection.js';
import { logger } from '../../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Custom migration provider that only loads migration files (not the migrator itself).
 */
class FilteredMigrationProvider extends FileMigrationProvider {
  async getMigrations() {
    const migrations = await super.getMigrations();

    // Filter out non-migration files (like this migrator.ts file)
    const filtered: typeof migrations = {};
    for (const [name, migration] of Object.entries(migrations)) {
      // Only include files that match the migration naming pattern (NNN_name)
      if (/^\d{3}_/.test(name)) {
        filtered[name] = migration;
      }
    }

    return filtered;
  }
}

/**
 * Creates and returns a configured Migrator instance.
 */
async function createMigrator(): Promise<Migrator> {
  await initializeDatabase();
  const db = getDatabase();

  const migrator = new Migrator({
    db,
    provider: new FilteredMigrationProvider({
      fs,
      path,
      migrationFolder: __dirname,
    }),
  });

  return migrator;
}

/**
 * Logs the results of a migration operation.
 */
function logMigrationResults(results: MigrationResultSet, operation: string): void {
  const { error, results: migrationResults } = results;

  if (migrationResults && migrationResults.length > 0) {
    for (const result of migrationResults) {
      if (result.status === 'Success') {
        logger.info(
          { migration: result.migrationName, direction: result.direction },
          `Migration ${operation} successful`
        );
      } else if (result.status === 'Error') {
        logger.error(
          { migration: result.migrationName, direction: result.direction },
          `Migration ${operation} failed`
        );
      } else {
        logger.warn(
          { migration: result.migrationName, status: result.status },
          `Migration ${operation} had unexpected status`
        );
      }
    }
  } else {
    logger.info(`No migrations to ${operation}`);
  }

  if (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const errorStack = error instanceof Error ? error.stack : undefined;
    logger.error({ error: errorMessage, stack: errorStack }, 'Migration error occurred');
    throw error;
  }
}

/**
 * Runs all pending migrations.
 */
async function migrateToLatest(): Promise<void> {
  logger.info('Running migrations to latest...');

  const migrator = await createMigrator();
  const results = await migrator.migrateToLatest();

  logMigrationResults(results, 'applied');
}

/**
 * Rolls back the most recent migration.
 */
async function migrateDown(): Promise<void> {
  logger.info('Rolling back last migration...');

  const migrator = await createMigrator();
  const results = await migrator.migrateDown();

  logMigrationResults(results, 'rolled back');
}

/**
 * Shows the current migration status.
 */
async function showStatus(): Promise<void> {
  logger.info('Checking migration status...');

  const migrator = await createMigrator();
  const migrations = await migrator.getMigrations();

  console.log('\nMigration Status:');
  console.log('=================\n');

  let pendingCount = 0;
  let appliedCount = 0;

  for (const migration of migrations) {
    const status = migration.executedAt ? 'Applied' : 'Pending';
    const date = migration.executedAt
      ? new Date(migration.executedAt).toISOString()
      : 'N/A';

    console.log(`  ${migration.name}`);
    console.log(`    Status: ${status}`);
    if (migration.executedAt) {
      console.log(`    Applied: ${date}`);
      appliedCount++;
    } else {
      pendingCount++;
    }
    console.log('');
  }

  console.log(`Total: ${migrations.length} migrations (${appliedCount} applied, ${pendingCount} pending)\n`);
}

/**
 * Main entry point for CLI execution.
 */
async function main(): Promise<void> {
  const command = process.argv[2] || 'latest';

  try {
    switch (command) {
      case 'latest':
      case 'up':
        await migrateToLatest();
        break;

      case 'down':
      case 'rollback':
        await migrateDown();
        break;

      case 'status':
        await showStatus();
        break;

      default:
        console.error(`Unknown command: ${command}`);
        console.error('Usage: npm run migrate [latest|down|status]');
        process.exit(1);
    }

    await closeDatabase();
    process.exit(0);
  } catch (error) {
    logger.error({ error }, 'Migration failed');
    await closeDatabase();
    process.exit(1);
  }
}

// Run if executed directly
main();

// Export for programmatic use
export { migrateToLatest, migrateDown, showStatus, createMigrator };
