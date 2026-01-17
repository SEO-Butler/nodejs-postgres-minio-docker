/**
 * Integration Test Setup
 *
 * Provides utilities for integration testing with a fully configured
 * Fastify instance connected to PostgreSQL and MinIO.
 *
 * Usage:
 * ```ts
 * import { createTestApp, closeTestApp } from './setup';
 *
 * let app: FastifyInstance;
 *
 * beforeAll(async () => {
 *   app = await createTestApp();
 * });
 *
 * afterAll(async () => {
 *   await closeTestApp(app);
 * });
 * ```
 */

import { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';

/**
 * Creates a configured Fastify application instance for testing.
 * The app is fully initialized with all plugins and routes but not listening.
 *
 * @returns Promise resolving to the configured Fastify instance
 */
export async function createTestApp(): Promise<FastifyInstance> {
  const app = await buildApp();

  // Initialize the app (runs all onReady hooks)
  await app.ready();

  return app;
}

/**
 * Gracefully closes the test application and cleans up resources.
 *
 * @param app - The Fastify instance to close
 */
export async function closeTestApp(app: FastifyInstance): Promise<void> {
  await app.close();
}

/**
 * Generates a unique test identifier to avoid collisions between parallel tests.
 *
 * @param prefix - Optional prefix for the identifier
 * @returns A unique string identifier
 */
export function generateTestId(prefix = 'test'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Waits for a specified amount of time.
 * Useful for timing-sensitive tests.
 *
 * @param ms - Milliseconds to wait
 */
export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Creates test resource data with optional overrides.
 *
 * @param overrides - Partial resource data to override defaults
 * @returns Complete resource creation payload
 */
export function createTestResourceData(overrides: Partial<{
  type: string;
  name: string;
  description: string;
  data: Record<string, unknown>;
  status: string;
}> = {}): {
  type: string;
  name: string;
  description?: string;
  data?: Record<string, unknown>;
  status?: string;
} {
  const testId = generateTestId('resource');
  return {
    type: overrides.type ?? 'test-type',
    name: overrides.name ?? `Test Resource ${testId}`,
    description: overrides.description,
    data: overrides.data,
    status: overrides.status,
  };
}

/**
 * Creates a simple test file buffer with content.
 *
 * @param content - Text content for the file
 * @param filename - Name of the file
 * @returns Object with buffer and metadata
 */
export function createTestFileData(
  content = 'Test file content',
  filename = 'test-file.txt'
): {
  buffer: Buffer;
  filename: string;
  mimetype: string;
} {
  return {
    buffer: Buffer.from(content, 'utf-8'),
    filename,
    mimetype: 'text/plain',
  };
}

/**
 * Creates a multipart form data boundary for file uploads.
 *
 * @param file - File data object
 * @param boundary - Multipart boundary string
 * @returns Buffer containing the multipart form data
 */
export function createMultipartFormData(
  file: { buffer: Buffer; filename: string; mimetype: string },
  boundary = '----TestBoundary'
): { body: Buffer; contentType: string } {
  const parts: Buffer[] = [];

  // File part
  parts.push(
    Buffer.from(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${file.filename}"\r\n` +
      `Content-Type: ${file.mimetype}\r\n\r\n`
    )
  );
  parts.push(file.buffer);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

  return {
    body: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

/**
 * Helper to clean up test resources after tests.
 * Silently handles cases where resources don't exist.
 *
 * @param app - Fastify instance
 * @param resourceIds - Array of resource IDs to delete
 */
export async function cleanupTestResources(
  app: FastifyInstance,
  resourceIds: string[]
): Promise<void> {
  for (const id of resourceIds) {
    try {
      await app.inject({
        method: 'DELETE',
        url: `/api/resources/${id}`,
      });
    } catch {
      // Ignore errors - resource may not exist
    }
  }
}

/**
 * Helper to clean up test files after tests.
 * Silently handles cases where files don't exist.
 *
 * @param app - Fastify instance
 * @param fileIds - Array of file IDs to delete
 */
export async function cleanupTestFiles(
  app: FastifyInstance,
  fileIds: string[]
): Promise<void> {
  for (const id of fileIds) {
    try {
      await app.inject({
        method: 'DELETE',
        url: `/api/files/${id}`,
      });
    } catch {
      // Ignore errors - file may not exist
    }
  }
}

/**
 * Validates that a response body matches the error response schema.
 *
 * @param body - Response body to validate
 * @param expectedCode - Expected error code (optional)
 */
export function assertErrorResponse(
  body: unknown,
  expectedCode?: string
): asserts body is { error: { code: string; message: string; details?: unknown } } {
  const response = body as Record<string, unknown>;
  if (!response.error || typeof response.error !== 'object') {
    throw new Error(`Expected error response, got: ${JSON.stringify(body)}`);
  }

  const error = response.error as Record<string, unknown>;
  if (typeof error.code !== 'string' || typeof error.message !== 'string') {
    throw new Error(`Invalid error response structure: ${JSON.stringify(body)}`);
  }

  if (expectedCode && error.code !== expectedCode) {
    throw new Error(`Expected error code "${expectedCode}", got "${error.code}"`);
  }
}

/**
 * Validates that a response contains valid pagination metadata.
 *
 * @param pagination - Pagination metadata to validate
 */
export function assertPaginationMeta(
  pagination: unknown
): asserts pagination is {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
} {
  const meta = pagination as Record<string, unknown>;
  if (
    typeof meta.page !== 'number' ||
    typeof meta.limit !== 'number' ||
    typeof meta.total !== 'number' ||
    typeof meta.totalPages !== 'number' ||
    typeof meta.hasNext !== 'boolean' ||
    typeof meta.hasPrev !== 'boolean'
  ) {
    throw new Error(`Invalid pagination metadata: ${JSON.stringify(pagination)}`);
  }
}

/**
 * Type guard for valid UUID format.
 *
 * @param value - Value to check
 * @returns True if value is a valid UUID string
 */
export function isValidUuid(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(value);
}

/**
 * Type guard for valid ISO date-time format.
 *
 * @param value - Value to check
 * @returns True if value is a valid ISO date-time string
 */
export function isValidIsoDateTime(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const date = new Date(value);
  return !isNaN(date.getTime()) && value.includes('T');
}
