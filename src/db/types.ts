/**
 * Kysely Database Type Definitions
 *
 * These types define the shape of our PostgreSQL tables for Kysely's
 * type-safe query builder. The Generated type indicates columns that
 * have database-level defaults (auto-generated UUIDs, timestamps).
 */

import { Generated, Selectable } from 'kysely';

/**
 * Root database interface mapping table names to their row types.
 * Kysely uses this to provide type-safe queries across all tables.
 */
export interface Database {
  files: FilesTable;
  resources: ResourcesTable;
  resource_files: ResourceFilesTable;
}

/**
 * Files table - stores metadata about uploaded files.
 *
 * The actual file content lives in MinIO; this table tracks:
 * - Original filename for display purposes
 * - Storage key for retrieving from MinIO
 * - MIME type for proper Content-Type headers
 * - Size for upload limits and storage quotas
 * - SHA-256 checksum for deduplication and integrity verification
 */
export interface FilesTable {
  /** UUID v4 primary key, auto-generated */
  id: Generated<string>;
  /** Original filename as uploaded by user */
  original_name: string;
  /** MinIO object key (path within bucket) */
  storage_key: string;
  /** MIME type (e.g., 'application/pdf', 'image/png') */
  mime_type: string;
  /** File size in bytes */
  size_bytes: number;
  /** SHA-256 hash for deduplication/integrity, null during upload */
  checksum_sha256: string | null;
  /** MinIO bucket name where file is stored */
  bucket: string;
  /** User identifier who uploaded the file, null for system uploads */
  uploaded_by: string | null;
  /** Flexible metadata storage (tags, custom properties, etc.) */
  metadata: Record<string, unknown>;
  /** Creation timestamp, auto-generated */
  created_at: Generated<Date>;
  /** Last update timestamp, auto-updated via trigger */
  updated_at: Generated<Date>;
}

/**
 * Resources table - generic entity storage.
 *
 * Designed for flexibility - the 'type' field enables storing
 * different resource types in one table while 'data' holds
 * type-specific JSON data.
 */
export interface ResourcesTable {
  /** UUID v4 primary key, auto-generated */
  id: Generated<string>;
  /** Resource type discriminator (e.g., 'project', 'document', 'task') */
  type: string;
  /** Human-readable resource name */
  name: string;
  /** Optional description */
  description: string | null;
  /** Type-specific data stored as JSONB */
  data: Record<string, unknown>;
  /** Current status (e.g., 'active', 'archived', 'draft') */
  status: string;
  /** Creation timestamp, auto-generated */
  created_at: Generated<Date>;
  /** Last update timestamp, auto-updated via trigger */
  updated_at: Generated<Date>;
}

/**
 * Resource-Files junction table for many-to-many relationships.
 *
 * A resource can have multiple files (attachments, versions, etc.)
 * and a file can belong to multiple resources. The 'relationship'
 * field describes the nature of the association.
 */
export interface ResourceFilesTable {
  /** Foreign key to resources.id */
  resource_id: string;
  /** Foreign key to files.id */
  file_id: string;
  /** Relationship type (e.g., 'attachment', 'thumbnail', 'version') */
  relationship: string;
  /** When the association was created */
  created_at: Generated<Date>;
}

/**
 * Type aliases for insert/update operations.
 * These exclude Generated fields that the database handles automatically.
 */
export type NewFile = Omit<FilesTable, 'id' | 'created_at' | 'updated_at'>;
export type FileUpdate = Partial<Omit<FilesTable, 'id' | 'created_at' | 'updated_at'>>;

export type NewResource = Omit<ResourcesTable, 'id' | 'created_at' | 'updated_at'>;
export type ResourceUpdate = Partial<Omit<ResourcesTable, 'id' | 'created_at' | 'updated_at'>>;

export type NewResourceFile = Omit<ResourceFilesTable, 'created_at'>;

// Selectable types for query results (Generated fields become plain types)
export type FileRow = Selectable<FilesTable>;
export type ResourceRow = Selectable<ResourcesTable>;
export type ResourceFileRow = Selectable<ResourceFilesTable>;
