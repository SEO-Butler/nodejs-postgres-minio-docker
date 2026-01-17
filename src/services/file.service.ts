/**
 * File Service
 *
 * Business logic for file operations including upload, download, delete,
 * and metadata management. This service coordinates between the database
 * and MinIO storage layer.
 *
 * Design decisions:
 * - Framework agnostic: No Fastify-specific code
 * - Dependency injection: Database and storage passed as parameters
 * - Transform layer: Converts snake_case DB rows to camelCase API responses
 */

import { Kysely } from 'kysely';
import { Readable } from 'node:stream';
import type { Database, FileRow, NewFile } from '../db/types.js';
import type { File } from '../schemas/file.schemas.js';
import type { PaginationMeta } from '../schemas/common.schemas.js';
import { NotFoundError, DatabaseError, ValidationError } from '../utils/errors.js';
import {
  uploadFile as storageUpload,
  downloadFile as storageDownload,
  deleteFile as storageDelete,
  getPresignedUrl as storagePresignedUrl,
  generateStorageKey,
} from '../storage/operations.js';

// =============================================================================
// Types
// =============================================================================

/**
 * Storage operations interface for dependency injection.
 * Allows mocking in tests and decouples from concrete storage implementation.
 */
export interface StorageOperations {
  uploadFile: typeof storageUpload;
  downloadFile: typeof storageDownload;
  deleteFile: typeof storageDelete;
  getPresignedUrl: typeof storagePresignedUrl;
  generateStorageKey: typeof generateStorageKey;
}

export interface ListFilesParams {
  db: Kysely<Database>;
  page: number;
  limit: number;
  sort?: string;
  order?: 'asc' | 'desc';
  bucket?: string;
  mimeType?: string;
  uploadedBy?: string;
}

export interface UploadFileParams {
  db: Kysely<Database>;
  storage: StorageOperations;
  file: {
    filename: string;
    mimetype: string;
    file: Readable;
  };
  bucket?: string;
  uploadedBy?: string;
  metadata?: Record<string, unknown>;
}

export interface DownloadFileParams {
  db: Kysely<Database>;
  storage: StorageOperations;
  id: string;
}

export interface DeleteFileParams {
  db: Kysely<Database>;
  storage: StorageOperations;
  id: string;
}

export interface GetPresignedUrlParams {
  db: Kysely<Database>;
  storage: StorageOperations;
  id: string;
  expiresIn?: number;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Transforms a database row (snake_case) to API response format (camelCase).
 * Handles date serialization to ISO strings.
 */
function toFileResponse(row: FileRow): File {
  return {
    id: row.id,
    originalName: row.original_name,
    storageKey: row.storage_key,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    checksumSha256: row.checksum_sha256,
    bucket: row.bucket,
    uploadedBy: row.uploaded_by,
    metadata: row.metadata,
    createdAt: row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at),
    updatedAt: row.updated_at instanceof Date
      ? row.updated_at.toISOString()
      : String(row.updated_at),
  };
}

/**
 * Calculates pagination metadata from query results.
 */
function calculatePagination(page: number, limit: number, total: number): PaginationMeta {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

/**
 * Maps camelCase sort field to snake_case database column.
 * Returns undefined for invalid fields to fall back to default.
 */
function mapSortField(field: string | undefined): string {
  const fieldMap: Record<string, string> = {
    id: 'id',
    originalName: 'original_name',
    storageKey: 'storage_key',
    mimeType: 'mime_type',
    sizeBytes: 'size_bytes',
    bucket: 'bucket',
    uploadedBy: 'uploaded_by',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  };
  return fieldMap[field ?? ''] ?? 'created_at';
}

/**
 * Consumes a readable stream and returns a buffer along with the total size.
 * Used during upload to calculate file size from streaming uploads.
 */
async function streamToBuffer(stream: Readable): Promise<{ buffer: Buffer; size: number }> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    chunks.push(buffer);
    size += buffer.length;
  }

  return {
    buffer: Buffer.concat(chunks),
    size,
  };
}

// =============================================================================
// Service Implementation
// =============================================================================

/**
 * Lists files with pagination and optional filters.
 *
 * @param params - Query parameters including pagination and filters
 * @returns Paginated list of files
 */
async function listFiles(params: ListFilesParams): Promise<{ data: File[]; pagination: PaginationMeta }> {
  const { db, page, limit, sort, order = 'desc', bucket, mimeType, uploadedBy } = params;

  try {
    // Build base query
    let query = db.selectFrom('files');

    // Apply filters
    if (bucket) {
      query = query.where('bucket', '=', bucket);
    }
    if (mimeType) {
      // Support prefix matching for MIME types (e.g., "image/" matches "image/png")
      if (mimeType.endsWith('/')) {
        query = query.where('mime_type', 'like', `${mimeType}%`);
      } else {
        query = query.where('mime_type', '=', mimeType);
      }
    }
    if (uploadedBy) {
      query = query.where('uploaded_by', '=', uploadedBy);
    }

    // Get total count for pagination
    const countResult = await query
      .select(db.fn.count<number>('id').as('count'))
      .executeTakeFirst();
    const total = Number(countResult?.count ?? 0);

    // Get paginated results
    const sortColumn = mapSortField(sort);
    const offset = (page - 1) * limit;

    const rows = await query
      .selectAll()
      .orderBy(sortColumn as keyof FileRow, order)
      .limit(limit)
      .offset(offset)
      .execute();

    return {
      data: rows.map(toFileResponse),
      pagination: calculatePagination(page, limit, total),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to list files: ${message}`);
  }
}

/**
 * Retrieves file metadata by ID.
 *
 * @param db - Database instance
 * @param id - File UUID
 * @returns File metadata
 * @throws NotFoundError if file doesn't exist
 */
async function getFileMeta(db: Kysely<Database>, id: string): Promise<File> {
  try {
    const row = await db
      .selectFrom('files')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    if (!row) {
      throw new NotFoundError('File', id);
    }

    return toFileResponse(row);
  } catch (error) {
    // Re-throw NotFoundError as-is
    if (error instanceof NotFoundError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to get file metadata: ${message}`);
  }
}

/**
 * Uploads a file to storage and creates a database record.
 *
 * Process:
 * 1. Buffer the stream to calculate size (required for DB record)
 * 2. Generate a unique storage key
 * 3. Upload to MinIO storage
 * 4. Create database record
 * 5. Return file metadata
 *
 * Note: For very large files, consider streaming directly to storage
 * and using headObject to get the size after upload.
 *
 * @param params - Upload parameters
 * @returns Created file metadata
 */
async function uploadFile(params: UploadFileParams): Promise<File> {
  const { db, storage, file, bucket = 'uploads', uploadedBy, metadata = {} } = params;

  // Validate filename
  if (!file.filename || file.filename.trim().length === 0) {
    throw new ValidationError('Filename is required');
  }

  // Buffer the stream to get size
  // Trade-off: Memory usage vs simplicity. For production with large files,
  // consider streaming to storage first, then querying size with headObject.
  const { buffer, size } = await streamToBuffer(file.file);

  // Generate unique storage key
  const storageKey = storage.generateStorageKey(file.filename, bucket);

  try {
    // Upload to storage
    await storage.uploadFile({
      bucket,
      key: storageKey,
      body: buffer,
      contentType: file.mimetype,
      metadata: {
        originalName: file.filename,
        ...(uploadedBy ? { uploadedBy } : {}),
      },
    });

    // Create database record
    const newFile: NewFile = {
      original_name: file.filename,
      storage_key: storageKey,
      mime_type: file.mimetype,
      size_bytes: size,
      checksum_sha256: null, // TODO: Calculate SHA-256 hash
      bucket,
      uploaded_by: uploadedBy ?? null,
      metadata,
    };

    const row = await db
      .insertInto('files')
      .values(newFile)
      .returningAll()
      .executeTakeFirstOrThrow();

    return toFileResponse(row);
  } catch (error) {
    // If DB insert failed but storage succeeded, we should clean up storage
    // In a production system, consider using a transaction pattern or
    // implementing a cleanup job for orphaned storage objects
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to create file record: ${message}`);
  }
}

/**
 * Downloads a file by ID.
 *
 * Returns both the stream and file metadata, allowing the caller
 * to set appropriate headers (Content-Type, Content-Disposition, etc.)
 *
 * @param params - Download parameters
 * @returns Stream and file metadata
 * @throws NotFoundError if file doesn't exist
 */
async function downloadFile(params: DownloadFileParams): Promise<{ stream: Readable; file: File }> {
  const { db, storage, id } = params;

  // Get file metadata first
  const file = await getFileMeta(db, id);

  // Download from storage
  const stream = await storage.downloadFile(file.bucket, file.storageKey);

  return { stream, file };
}

/**
 * Deletes a file from both storage and database.
 *
 * Order of operations:
 * 1. Verify file exists in database
 * 2. Delete from storage (idempotent)
 * 3. Delete from database
 *
 * Note: If storage delete fails, we don't delete from DB to maintain consistency.
 * If DB delete fails after storage delete, we may have orphaned DB records.
 * Consider implementing a cleanup job for production use.
 *
 * @param params - Delete parameters
 * @throws NotFoundError if file doesn't exist
 */
async function deleteFile(params: DeleteFileParams): Promise<void> {
  const { db, storage, id } = params;

  // Get file metadata first (will throw NotFoundError if not found)
  const file = await getFileMeta(db, id);

  // Delete from storage first
  await storage.deleteFile(file.bucket, file.storageKey);

  // Delete from database
  try {
    const result = await db
      .deleteFrom('files')
      .where('id', '=', id)
      .executeTakeFirst();

    // Check if anything was actually deleted
    if (!result.numDeletedRows || result.numDeletedRows === 0n) {
      // This shouldn't happen since we verified existence above,
      // but handle it gracefully
      throw new NotFoundError('File', id);
    }
  } catch (error) {
    if (error instanceof NotFoundError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to delete file record: ${message}`);
  }
}

/**
 * Generates a presigned URL for direct file access.
 *
 * Useful for:
 * - Offloading downloads from the API server
 * - Temporary public access to private files
 * - Browser-direct downloads
 *
 * @param params - Presigned URL parameters
 * @returns Presigned URL string
 * @throws NotFoundError if file doesn't exist
 */
async function getPresignedUrl(params: GetPresignedUrlParams): Promise<string> {
  const { db, storage, id, expiresIn = 3600 } = params;

  // Get file metadata first (will throw NotFoundError if not found)
  const file = await getFileMeta(db, id);

  // Generate presigned URL
  return storage.getPresignedUrl(file.bucket, file.storageKey, expiresIn);
}

// =============================================================================
// Service Export
// =============================================================================

/**
 * File service object with all file operations.
 * Export as object with methods for easier mocking and testing.
 */
export const fileService = {
  listFiles,
  getFileMeta,
  uploadFile,
  downloadFile,
  deleteFile,
  getPresignedUrl,
};

// Also export individual functions for flexibility
export {
  listFiles,
  getFileMeta,
  uploadFile,
  downloadFile,
  deleteFile,
  getPresignedUrl,
  toFileResponse,
  calculatePagination,
};
