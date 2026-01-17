/**
 * Service Layer Exports
 *
 * Central export point for all business logic services.
 * Services contain framework-agnostic business logic and are
 * called by route handlers.
 *
 * @example
 * ```typescript
 * import { fileService, resourceService } from './services/index.js';
 *
 * // Use the service objects
 * const files = await fileService.listFiles({ db, page: 1, limit: 20 });
 * const resource = await resourceService.getResource(db, id);
 *
 * // Or import individual functions
 * import { uploadFile, createResource } from './services/index.js';
 * ```
 */

// =============================================================================
// File Service
// =============================================================================

export {
  fileService,
  listFiles,
  getFileMeta,
  uploadFile,
  downloadFile,
  deleteFile,
  getPresignedUrl,
  toFileResponse,
} from './file.service.js';

export type {
  StorageOperations,
  ListFilesParams,
  UploadFileParams,
  DownloadFileParams,
  DeleteFileParams,
  GetPresignedUrlParams,
} from './file.service.js';

// =============================================================================
// Resource Service
// =============================================================================

export {
  resourceService,
  listResources,
  getResource,
  createResource,
  updateResource,
  deleteResource,
  bulkDeleteResources,
  toResourceResponse,
} from './resource.service.js';

export type {
  ListResourcesParams,
  CreateResourceInput,
  UpdateResourceInput,
} from './resource.service.js';

// =============================================================================
// Shared Utilities
// =============================================================================

// Re-export calculatePagination from file.service (both services have identical implementations)
export { calculatePagination } from './file.service.js';
