/**
 * TypeBox schemas for file operations.
 * Handles file upload, metadata retrieval, and deletion for MinIO storage.
 */

import { Type, Static } from '@sinclair/typebox';
import { PaginationMetaSchema, PaginationQuerySchema } from './common.schemas.js';

// =============================================================================
// File Entity Schema
// =============================================================================

/**
 * Complete file metadata schema as stored in the database.
 * Represents a file stored in MinIO with its associated metadata.
 *
 * Note: Property names use camelCase but map to snake_case columns in PostgreSQL.
 * The data access layer handles this transformation.
 */
export const FileSchema = Type.Object({
  /** Unique identifier for the file */
  id: Type.String({ format: 'uuid' }),
  /** Original filename as uploaded by the user */
  originalName: Type.String(),
  /** Object key/path in MinIO storage */
  storageKey: Type.String(),
  /** MIME type of the file (e.g., "image/png", "application/pdf") */
  mimeType: Type.String(),
  /** File size in bytes */
  sizeBytes: Type.Number(),
  /** SHA-256 checksum for integrity verification (null if not computed) */
  checksumSha256: Type.Union([Type.String(), Type.Null()]),
  /** MinIO bucket where the file is stored */
  bucket: Type.String(),
  /** User ID who uploaded the file (null for anonymous uploads) */
  uploadedBy: Type.Union([Type.String(), Type.Null()]),
  /** Additional user-defined metadata (key-value pairs) */
  metadata: Type.Record(Type.String(), Type.Unknown()),
  /** Timestamp when the file was uploaded */
  createdAt: Type.String({ format: 'date-time' }),
  /** Timestamp when metadata was last updated */
  updatedAt: Type.String({ format: 'date-time' }),
});
export type File = Static<typeof FileSchema>;

// =============================================================================
// File Query Schemas
// =============================================================================

/**
 * Query parameters for listing files.
 * Extends pagination with file-specific filters.
 */
export const ListFilesQuerySchema = Type.Intersect([
  PaginationQuerySchema,
  Type.Object({
    /** Filter by bucket name */
    bucket: Type.Optional(Type.String()),
    /** Filter by MIME type (exact match or prefix like "image/") */
    mimeType: Type.Optional(Type.String()),
    /** Filter by uploader ID */
    uploadedBy: Type.Optional(Type.String()),
  }),
]);
export type ListFilesQuery = Static<typeof ListFilesQuerySchema>;

/**
 * Query parameters for file upload endpoint.
 * Controls where and how the file is stored.
 */
export const UploadFileQuerySchema = Type.Object({
  /** Target bucket for storage (defaults to 'uploads') */
  bucket: Type.Optional(Type.String({ default: 'uploads' })),
  /** User ID to associate with the upload */
  uploadedBy: Type.Optional(Type.String()),
});
export type UploadFileQuery = Static<typeof UploadFileQuerySchema>;

// =============================================================================
// File Response Schemas
// =============================================================================

/**
 * Response schema for listing files (paginated).
 */
export const ListFilesResponseSchema = Type.Object({
  data: Type.Array(FileSchema),
  pagination: PaginationMetaSchema,
});
export type ListFilesResponse = Static<typeof ListFilesResponseSchema>;

/**
 * Response schema for getting single file metadata.
 * Returns the complete file entity.
 */
export const GetFileMetaResponseSchema = FileSchema;
export type GetFileMetaResponse = Static<typeof GetFileMetaResponseSchema>;

/**
 * Response schema for successful file upload.
 * Returns the newly created file metadata.
 */
export const UploadFileResponseSchema = Type.Object({
  /** The created file metadata */
  file: FileSchema,
  /** Pre-signed URL for direct download (optional, time-limited) */
  downloadUrl: Type.Optional(Type.String({ format: 'uri' })),
});
export type UploadFileResponse = Static<typeof UploadFileResponseSchema>;

/**
 * Response schema for file deletion.
 */
export const DeleteFileResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
});
export type DeleteFileResponse = Static<typeof DeleteFileResponseSchema>;

// =============================================================================
// Pre-signed URL Schemas
// =============================================================================

/**
 * Query parameters for generating pre-signed URLs.
 */
export const PresignedUrlQuerySchema = Type.Object({
  /** URL expiration time in seconds (default: 3600 = 1 hour) */
  expiresIn: Type.Optional(Type.Number({ minimum: 60, maximum: 604800, default: 3600 })),
});
export type PresignedUrlQuery = Static<typeof PresignedUrlQuerySchema>;

/**
 * Response schema for pre-signed URL generation.
 */
export const PresignedUrlResponseSchema = Type.Object({
  /** The pre-signed URL for download */
  url: Type.String({ format: 'uri' }),
  /** URL expiration timestamp */
  expiresAt: Type.String({ format: 'date-time' }),
});
export type PresignedUrlResponse = Static<typeof PresignedUrlResponseSchema>;
