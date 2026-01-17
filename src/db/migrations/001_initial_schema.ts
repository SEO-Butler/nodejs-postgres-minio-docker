/**
 * Initial Database Schema Migration
 *
 * Creates the foundational tables for the application:
 * - files: File metadata storage (actual files in MinIO)
 * - resources: Generic entity storage with JSONB data
 * - resource_files: Many-to-many junction table
 *
 * Also sets up:
 * - uuid-ossp extension for UUID generation
 * - updated_at trigger function for automatic timestamp updates
 * - Appropriate indexes for common query patterns
 */

import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // Enable UUID extension for uuid_generate_v4()
  await sql`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`.execute(db);

  // Create updated_at trigger function
  // This function is reused by all tables with updated_at columns
  await sql`
    CREATE OR REPLACE FUNCTION update_updated_at_column()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $$ language 'plpgsql'
  `.execute(db);

  // ============================================
  // Files Table
  // ============================================
  await db.schema
    .createTable('files')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`uuid_generate_v4()`)
    )
    .addColumn('original_name', 'varchar(512)', (col) => col.notNull())
    .addColumn('storage_key', 'varchar(1024)', (col) => col.notNull())
    .addColumn('mime_type', 'varchar(255)', (col) => col.notNull())
    .addColumn('size_bytes', 'bigint', (col) => col.notNull())
    .addColumn('checksum_sha256', 'char(64)')
    .addColumn('bucket', 'varchar(255)', (col) => col.notNull())
    .addColumn('uploaded_by', 'varchar(255)')
    .addColumn('metadata', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`)
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`)
    )
    .execute();

  // Indexes for files table
  // Storage key should be unique within a bucket
  await db.schema
    .createIndex('files_bucket_storage_key_idx')
    .on('files')
    .columns(['bucket', 'storage_key'])
    .unique()
    .execute();

  // For finding files by uploader
  await db.schema
    .createIndex('files_uploaded_by_idx')
    .on('files')
    .column('uploaded_by')
    .execute();

  // For duplicate detection via checksum
  await db.schema
    .createIndex('files_checksum_sha256_idx')
    .on('files')
    .column('checksum_sha256')
    .execute();

  // For listing files by creation date
  await db.schema
    .createIndex('files_created_at_idx')
    .on('files')
    .column('created_at')
    .execute();

  // For MIME type filtering
  await db.schema
    .createIndex('files_mime_type_idx')
    .on('files')
    .column('mime_type')
    .execute();

  // updated_at trigger for files
  await sql`
    CREATE TRIGGER files_updated_at_trigger
    BEFORE UPDATE ON files
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // ============================================
  // Resources Table
  // ============================================
  await db.schema
    .createTable('resources')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`uuid_generate_v4()`)
    )
    .addColumn('type', 'varchar(100)', (col) => col.notNull())
    .addColumn('name', 'varchar(512)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('data', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('active'))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`)
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`)
    )
    .execute();

  // Indexes for resources table
  // For filtering by type (most common query pattern)
  await db.schema
    .createIndex('resources_type_idx')
    .on('resources')
    .column('type')
    .execute();

  // For filtering by status
  await db.schema
    .createIndex('resources_status_idx')
    .on('resources')
    .column('status')
    .execute();

  // Composite index for common type+status queries
  await db.schema
    .createIndex('resources_type_status_idx')
    .on('resources')
    .columns(['type', 'status'])
    .execute();

  // For listing by creation date
  await db.schema
    .createIndex('resources_created_at_idx')
    .on('resources')
    .column('created_at')
    .execute();

  // GIN index for JSONB data queries
  await sql`
    CREATE INDEX resources_data_gin_idx ON resources USING gin (data)
  `.execute(db);

  // updated_at trigger for resources
  await sql`
    CREATE TRIGGER resources_updated_at_trigger
    BEFORE UPDATE ON resources
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column()
  `.execute(db);

  // ============================================
  // Resource Files Junction Table
  // ============================================
  await db.schema
    .createTable('resource_files')
    .addColumn('resource_id', 'uuid', (col) =>
      col.notNull().references('resources.id').onDelete('cascade')
    )
    .addColumn('file_id', 'uuid', (col) =>
      col.notNull().references('files.id').onDelete('cascade')
    )
    .addColumn('relationship', 'varchar(100)', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`CURRENT_TIMESTAMP`)
    )
    .addPrimaryKeyConstraint('resource_files_pkey', ['resource_id', 'file_id', 'relationship'])
    .execute();

  // Index for finding all resources that use a specific file
  await db.schema
    .createIndex('resource_files_file_id_idx')
    .on('resource_files')
    .column('file_id')
    .execute();

  // Index for filtering by relationship type
  await db.schema
    .createIndex('resource_files_relationship_idx')
    .on('resource_files')
    .column('relationship')
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Drop tables in reverse order due to foreign key constraints
  await db.schema.dropTable('resource_files').ifExists().execute();
  await db.schema.dropTable('resources').ifExists().execute();
  await db.schema.dropTable('files').ifExists().execute();

  // Drop the trigger function
  await sql`DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE`.execute(db);

  // Note: We don't drop uuid-ossp as other parts of the system might use it
}
