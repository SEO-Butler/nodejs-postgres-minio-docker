/**
 * Schema Index
 *
 * Central export point for all TypeBox validation schemas.
 * Import from this file for cleaner imports throughout the application.
 *
 * @example
 * import { FileSchema, ResourceSchema, PaginationQuerySchema } from '@/schemas';
 * // or
 * import { schemas } from '@/schemas';
 * const file: schemas.File = ...;
 */

// =============================================================================
// Re-export all schemas and types from individual modules
// =============================================================================

// Common schemas - shared across the application
export {
  // Schemas
  UuidSchema,
  PaginationQuerySchema,
  PaginationMetaSchema,
  ErrorResponseSchema,
  IdParamSchema,
  SuccessResponseSchema,
  // Types
  type Uuid,
  type PaginationQuery,
  type PaginationMeta,
  type ErrorResponse,
  type IdParam,
  type SuccessResponse,
  // Utility functions
  createPaginatedResponseSchema,
} from './common.schemas.js';

// File schemas - MinIO file operations
export {
  // Schemas
  FileSchema,
  ListFilesQuerySchema,
  UploadFileQuerySchema,
  ListFilesResponseSchema,
  GetFileMetaResponseSchema,
  UploadFileResponseSchema,
  DeleteFileResponseSchema,
  PresignedUrlQuerySchema,
  PresignedUrlResponseSchema,
  // Types
  type File,
  type ListFilesQuery,
  type UploadFileQuery,
  type ListFilesResponse,
  type GetFileMetaResponse,
  type UploadFileResponse,
  type DeleteFileResponse,
  type PresignedUrlQuery,
  type PresignedUrlResponse,
} from './file.schemas.js';

// Resource schemas - generic resource CRUD
export {
  // Schemas
  ResourceStatusSchema,
  ResourceSchema,
  CreateResourceBodySchema,
  UpdateResourceBodySchema,
  ListResourcesQuerySchema,
  ListResourcesResponseSchema,
  GetResourceResponseSchema,
  CreateResourceResponseSchema,
  UpdateResourceResponseSchema,
  DeleteResourceResponseSchema,
  BulkResourceIdsSchema,
  BulkDeleteResponseSchema,
  // Types
  type ResourceStatus,
  type Resource,
  type CreateResourceBody,
  type UpdateResourceBody,
  type ListResourcesQuery,
  type ListResourcesResponse,
  type GetResourceResponse,
  type CreateResourceResponse,
  type UpdateResourceResponse,
  type DeleteResourceResponse,
  type BulkResourceIds,
  type BulkDeleteResponse,
} from './resource.schemas.js';

// =============================================================================
// Namespace export for grouped access
// =============================================================================

import * as commonSchemas from './common.schemas.js';
import * as fileSchemas from './file.schemas.js';
import * as resourceSchemas from './resource.schemas.js';

export const schemas = {
  common: commonSchemas,
  file: fileSchemas,
  resource: resourceSchemas,
} as const;
