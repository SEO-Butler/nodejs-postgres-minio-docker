/**
 * Storage module for MinIO/S3-compatible object storage.
 *
 * This module provides a complete interface for file storage operations
 * using the AWS S3 SDK configured for MinIO compatibility.
 *
 * @example
 * import { storage, generateStorageKey } from './storage';
 *
 * // Generate a unique key for a new upload
 * const key = generateStorageKey('my-document.pdf');
 *
 * // Upload a file
 * await storage.uploadFile({
 *   bucket: 'uploads',
 *   key,
 *   body: fileBuffer,
 *   contentType: 'application/pdf'
 * });
 *
 * // Get a presigned URL for download
 * const url = await storage.getPresignedUrl('uploads', key);
 */

// Re-export the S3 client for advanced use cases
export { s3Client } from './client.js';

// Re-export all storage operations
export {
  generateStorageKey,
  uploadFile,
  downloadFile,
  deleteFile,
  getPresignedUrl,
  headObject,
  type UploadParams,
  type HeadObjectResult,
} from './operations.js';

// Convenience namespace export for organized access
import { s3Client } from './client.js';
import {
  generateStorageKey,
  uploadFile,
  downloadFile,
  deleteFile,
  getPresignedUrl,
  headObject,
} from './operations.js';

/**
 * Storage client with all operations bundled together.
 *
 * @example
 * import { storage } from './storage';
 *
 * await storage.uploadFile({ ... });
 * const stream = await storage.downloadFile('bucket', 'key');
 * const url = await storage.getPresignedUrl('bucket', 'key');
 */
export const storage = {
  client: s3Client,
  generateStorageKey,
  uploadFile,
  downloadFile,
  deleteFile,
  getPresignedUrl,
  headObject,
} as const;
