import { validateEnv } from './env.js';

const env = validateEnv();

/**
 * Storage configuration for MinIO/S3 compatible storage.
 * All values are sourced from environment variables with sensible defaults.
 */
export const storageConfig = {
  /** MinIO/S3 endpoint URL (e.g., http://localhost:9000) */
  endpoint: env.MINIO_ENDPOINT,

  /** Access key for authentication */
  accessKey: env.MINIO_ROOT_USER,

  /** Secret key for authentication */
  secretKey: env.MINIO_ROOT_PASSWORD,

  /** Default bucket name for file uploads */
  bucket: env.MINIO_BUCKET,

  /** Maximum allowed file size in bytes (default: 50MB) */
  maxFileSize: env.MAX_FILE_SIZE,
};

export type StorageConfig = typeof storageConfig;
