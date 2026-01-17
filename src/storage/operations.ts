import { Readable } from 'node:stream';
import {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  type PutObjectCommandInput,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';
import { s3Client } from './client.js';
import { StorageError } from '../utils/errors.js';

/**
 * Parameters for file upload operation.
 */
export interface UploadParams {
  /** Target bucket name */
  bucket: string;
  /** Object key (path) in the bucket */
  key: string;
  /** File content as Buffer or readable stream */
  body: Readable | Buffer;
  /** MIME type of the file */
  contentType: string;
  /** Optional custom metadata */
  metadata?: Record<string, string>;
}

/**
 * Response from headObject operation.
 */
export interface HeadObjectResult {
  /** File size in bytes */
  contentLength: number;
  /** MIME type of the file */
  contentType: string;
  /** Entity tag (hash) of the object */
  etag: string;
}

/**
 * Generates a unique storage key for a file.
 *
 * Format: {year}/{month}/{day}/{uuid12}_{sanitized_filename}
 *
 * @param originalName - Original filename from upload
 * @param _bucket - Optional bucket name (unused, for future bucket-specific logic)
 * @returns Unique storage key
 *
 * @example
 * generateStorageKey('My Document.pdf')
 * // Returns: '2026/01/16/a1b2c3d4e5f6_my-document.pdf'
 */
export function generateStorageKey(originalName: string, _bucket?: string): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  // Generate a 12-character UUID prefix (first 12 chars of a v4 UUID)
  const uuid12 = uuidv4().replace(/-/g, '').slice(0, 12);

  // Sanitize filename: lowercase, replace special chars, limit length
  const sanitized = sanitizeFilename(originalName);

  return `${year}/${month}/${day}/${uuid12}_${sanitized}`;
}

/**
 * Sanitizes a filename for safe storage.
 *
 * - Converts to lowercase
 * - Replaces spaces and special characters with hyphens
 * - Removes consecutive hyphens
 * - Limits to 100 characters
 * - Preserves file extension
 *
 * @param filename - Original filename
 * @returns Sanitized filename
 */
function sanitizeFilename(filename: string): string {
  // Extract extension if present
  const lastDot = filename.lastIndexOf('.');
  const hasExtension = lastDot > 0 && lastDot < filename.length - 1;

  let name = hasExtension ? filename.slice(0, lastDot) : filename;
  const extension = hasExtension ? filename.slice(lastDot).toLowerCase() : '';

  // Sanitize the name part
  name = name
    .toLowerCase()
    // Replace spaces and underscores with hyphens
    .replace(/[\s_]+/g, '-')
    // Remove any character that isn't alphanumeric or hyphen
    .replace(/[^a-z0-9-]/g, '')
    // Collapse multiple hyphens into one
    .replace(/-+/g, '-')
    // Remove leading/trailing hyphens
    .replace(/^-+|-+$/g, '');

  // Ensure we have at least something
  if (!name) {
    name = 'file';
  }

  // Limit total length to 100 characters (including extension)
  const maxNameLength = 100 - extension.length;
  if (name.length > maxNameLength) {
    name = name.slice(0, maxNameLength);
    // Clean up if we cut mid-word
    name = name.replace(/-+$/, '');
  }

  return name + extension;
}

/**
 * Uploads a file to MinIO/S3 storage.
 *
 * Supports both Buffer and Readable stream inputs for memory-efficient
 * handling of large files.
 *
 * @param params - Upload parameters
 * @throws StorageError if upload fails
 *
 * @example
 * // Upload from Buffer
 * await uploadFile({
 *   bucket: 'uploads',
 *   key: '2026/01/16/abc123_document.pdf',
 *   body: fileBuffer,
 *   contentType: 'application/pdf',
 *   metadata: { originalName: 'My Document.pdf' }
 * });
 *
 * @example
 * // Upload from stream
 * const stream = fs.createReadStream('/path/to/file');
 * await uploadFile({
 *   bucket: 'uploads',
 *   key: '2026/01/16/abc123_image.jpg',
 *   body: stream,
 *   contentType: 'image/jpeg'
 * });
 */
export async function uploadFile(params: UploadParams): Promise<void> {
  const { bucket, key, body, contentType, metadata } = params;

  const commandInput: PutObjectCommandInput = {
    Bucket: bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
  };

  // Add metadata if provided
  if (metadata && Object.keys(metadata).length > 0) {
    commandInput.Metadata = metadata;
  }

  try {
    const command = new PutObjectCommand(commandInput);
    await s3Client.send(command);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new StorageError(`Failed to upload file to ${bucket}/${key}: ${message}`, {
      bucket,
      key,
      contentType,
      originalError: message,
    });
  }
}

/**
 * Downloads a file from MinIO/S3 storage.
 *
 * Returns a readable stream for memory-efficient handling of large files.
 * The caller is responsible for consuming or destroying the stream.
 *
 * @param bucket - Bucket name
 * @param key - Object key
 * @returns Readable stream of file contents
 * @throws StorageError if download fails or file not found
 *
 * @example
 * const stream = await downloadFile('uploads', '2026/01/16/abc123_document.pdf');
 * stream.pipe(res); // Pipe to HTTP response
 */
export async function downloadFile(bucket: string, key: string): Promise<Readable> {
  try {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    const response = await s3Client.send(command);

    if (!response.Body) {
      throw new StorageError(`Empty response body for ${bucket}/${key}`, {
        bucket,
        key,
      });
    }

    // AWS SDK v3 returns a web stream, convert to Node.js Readable
    // The Body is of type SdkStream which extends Readable
    return response.Body as Readable;
  } catch (error) {
    // Check if it's a "not found" error from S3/MinIO
    if (error instanceof Error && error.name === 'NoSuchKey') {
      throw new StorageError(`File not found: ${bucket}/${key}`, {
        bucket,
        key,
        code: 'NOT_FOUND',
      });
    }

    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new StorageError(`Failed to download file from ${bucket}/${key}: ${message}`, {
      bucket,
      key,
      originalError: message,
    });
  }
}

/**
 * Deletes a file from MinIO/S3 storage.
 *
 * Note: S3/MinIO delete operations are idempotent - deleting a non-existent
 * file does not throw an error.
 *
 * @param bucket - Bucket name
 * @param key - Object key
 * @throws StorageError if delete operation fails
 *
 * @example
 * await deleteFile('uploads', '2026/01/16/abc123_document.pdf');
 */
export async function deleteFile(bucket: string, key: string): Promise<void> {
  try {
    const command = new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    await s3Client.send(command);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new StorageError(`Failed to delete file ${bucket}/${key}: ${message}`, {
      bucket,
      key,
      originalError: message,
    });
  }
}

/**
 * Generates a presigned URL for temporary direct access to a file.
 *
 * Useful for:
 * - Direct browser downloads without proxying through the API
 * - Temporary public access to private files
 * - Reducing server bandwidth for file downloads
 *
 * @param bucket - Bucket name
 * @param key - Object key
 * @param expiresIn - URL validity in seconds (default: 3600 = 1 hour)
 * @returns Presigned URL string
 * @throws StorageError if URL generation fails
 *
 * @example
 * const url = await getPresignedUrl('uploads', '2026/01/16/abc123_document.pdf');
 * // Returns: 'http://minio:9000/uploads/2026/01/16/abc123_document.pdf?X-Amz-...'
 *
 * @example
 * // Short-lived URL (5 minutes)
 * const url = await getPresignedUrl('uploads', 'path/to/file.pdf', 300);
 */
export async function getPresignedUrl(
  bucket: string,
  key: string,
  expiresIn: number = 3600
): Promise<string> {
  try {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    const url = await getSignedUrl(s3Client, command, { expiresIn });
    return url;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new StorageError(`Failed to generate presigned URL for ${bucket}/${key}: ${message}`, {
      bucket,
      key,
      expiresIn,
      originalError: message,
    });
  }
}

/**
 * Retrieves metadata about a file without downloading its contents.
 *
 * Useful for:
 * - Checking if a file exists
 * - Getting file size before download
 * - Validating file type
 * - Cache validation using ETag
 *
 * @param bucket - Bucket name
 * @param key - Object key
 * @returns Object metadata or null if not found
 * @throws StorageError if operation fails (except for not found)
 *
 * @example
 * const meta = await headObject('uploads', '2026/01/16/abc123_document.pdf');
 * if (meta) {
 *   console.log(`File size: ${meta.contentLength} bytes`);
 *   console.log(`Type: ${meta.contentType}`);
 * } else {
 *   console.log('File not found');
 * }
 */
export async function headObject(
  bucket: string,
  key: string
): Promise<HeadObjectResult | null> {
  try {
    const command = new HeadObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    const response = await s3Client.send(command);

    return {
      contentLength: response.ContentLength ?? 0,
      contentType: response.ContentType ?? 'application/octet-stream',
      etag: response.ETag ?? '',
    };
  } catch (error) {
    // Return null for "not found" errors - this is expected behavior
    if (error instanceof Error && (error.name === 'NotFound' || error.name === 'NoSuchKey')) {
      return null;
    }

    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new StorageError(`Failed to get metadata for ${bucket}/${key}: ${message}`, {
      bucket,
      key,
      originalError: message,
    });
  }
}
