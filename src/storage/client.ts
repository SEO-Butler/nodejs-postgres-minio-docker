import { S3Client } from '@aws-sdk/client-s3';
import { config } from '../config/index.js';

/**
 * S3-compatible client configured for MinIO.
 *
 * Key configuration notes:
 * - `forcePathStyle: true` is required for MinIO compatibility
 * - Region is set to 'us-east-1' as a placeholder (MinIO ignores this)
 * - Credentials are sourced from environment configuration
 */
export const s3Client = new S3Client({
  endpoint: config.storage.endpoint,
  // Region is required by AWS SDK but ignored by MinIO
  region: 'us-east-1',
  credentials: {
    accessKeyId: config.storage.accessKey,
    secretAccessKey: config.storage.secretKey,
  },
  // Required for MinIO - uses path-style URLs instead of virtual-hosted style
  // e.g., http://minio:9000/bucket/key instead of http://bucket.minio:9000/key
  forcePathStyle: true,
});
