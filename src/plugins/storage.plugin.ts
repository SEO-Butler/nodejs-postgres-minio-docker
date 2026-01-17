/**
 * Storage Plugin for Fastify
 *
 * Decorates the Fastify instance with MinIO/S3-compatible storage operations.
 * Provides a unified interface for file storage with all operations available
 * through `fastify.storage.*`.
 *
 * @example
 * import storagePlugin from './plugins/storage.plugin.js';
 *
 * await fastify.register(storagePlugin);
 *
 * // Now available on the fastify instance:
 * const key = fastify.storage.generateStorageKey('document.pdf');
 * await fastify.storage.uploadFile({ bucket: 'uploads', key, body, contentType });
 * const health = await fastify.checkStorageHealth();
 */

import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { ListBucketsCommand } from '@aws-sdk/client-s3';
import {
  s3Client,
  generateStorageKey,
  uploadFile,
  downloadFile,
  deleteFile,
  getPresignedUrl,
  headObject,
} from '../storage/index.js';
import { config } from '../config/index.js';

const storagePlugin: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  fastify.log.info(
    { endpoint: config.storage.endpoint, bucket: config.storage.bucket },
    'Initializing storage plugin...'
  );

  // Create the storage operations object
  const storage = {
    generateStorageKey,
    uploadFile,
    downloadFile,
    deleteFile,
    getPresignedUrl,
    headObject,
  };

  // Decorate fastify instance with storage operations
  fastify.decorate('storage', storage);

  // Create health check function for MinIO connectivity
  const checkStorageHealth = async (): Promise<{ healthy: boolean; latencyMs: number }> => {
    const start = Date.now();

    try {
      // ListBuckets is a lightweight operation to verify connectivity
      const command = new ListBucketsCommand({});
      await s3Client.send(command);

      return {
        healthy: true,
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      fastify.log.warn({ error: message }, 'Storage health check failed');

      return {
        healthy: false,
        latencyMs: Date.now() - start,
      };
    }
  };

  // Decorate with health check helper
  fastify.decorate('checkStorageHealth', checkStorageHealth);

  // Verify storage connectivity on startup (non-blocking warning)
  try {
    const health = await checkStorageHealth();
    if (health.healthy) {
      fastify.log.info(
        { latencyMs: health.latencyMs, bucket: config.storage.bucket },
        'Storage plugin initialized successfully'
      );
    } else {
      fastify.log.warn(
        { endpoint: config.storage.endpoint },
        'Storage plugin initialized but MinIO may not be available yet'
      );
    }
  } catch (error) {
    // Log warning but don't fail plugin initialization
    // MinIO might become available later (container startup timing)
    const message = error instanceof Error ? error.message : 'Unknown error';
    fastify.log.warn(
      { error: message, endpoint: config.storage.endpoint },
      'Could not verify storage connectivity during plugin initialization'
    );
  }

  // No cleanup hook needed for S3 client (stateless HTTP client)
  // Connection cleanup is handled automatically by the AWS SDK
};

export default fp(storagePlugin, {
  name: 'storage',
});
