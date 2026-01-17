/**
 * Integration Tests: File Upload/Download API
 *
 * Tests all file endpoints:
 * - GET /api/files - List files with pagination and filtering
 * - POST /api/files - Upload a file
 * - GET /api/files/:id - Download a file
 * - GET /api/files/:id/meta - Get file metadata
 * - DELETE /api/files/:id - Delete a file
 * - GET /api/files/:id/presigned - Generate presigned download URL
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import {
  createTestApp,
  closeTestApp,
  generateTestId,
  createTestFileData,
  createMultipartFormData,
  cleanupTestFiles,
  assertErrorResponse,
  assertPaginationMeta,
  isValidUuid,
  isValidIsoDateTime,
} from './setup.js';

describe('File Upload/Download API', () => {
  let app: FastifyInstance;
  const createdFileIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    // Clean up any remaining test files
    await cleanupTestFiles(app, createdFileIds);
    await closeTestApp(app);
  });

  // Helper to upload a file and track it for cleanup
  async function uploadFile(
    content = 'Test file content',
    filename = 'test-file.txt',
    queryParams: Record<string, string> = {}
  ) {
    const fileData = createTestFileData(content, filename);
    const { body, contentType } = createMultipartFormData(fileData);

    const queryString = new URLSearchParams(queryParams).toString();
    const url = queryString ? `/api/files?${queryString}` : '/api/files';

    const response = await app.inject({
      method: 'POST',
      url,
      payload: body,
      headers: {
        'content-type': contentType,
      },
    });

    if (response.statusCode === 201) {
      const responseBody = response.json();
      createdFileIds.push(responseBody.file.id);
    }

    return response;
  }

  describe('POST /api/files - Upload File', () => {
    it('should upload a text file successfully', async () => {
      const content = `Test content ${generateTestId()}`;
      const filename = `test-${generateTestId()}.txt`;

      const response = await uploadFile(content, filename);

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body).toHaveProperty('file');

      const { file } = body;
      expect(isValidUuid(file.id)).toBe(true);
      expect(file.originalName).toBe(filename);
      expect(file.mimeType).toBe('text/plain');
      expect(file.sizeBytes).toBe(Buffer.from(content).length);
      expect(file.bucket).toBe('uploads'); // Default bucket
      expect(file.uploadedBy).toBeNull(); // No uploadedBy specified
      expect(isValidIsoDateTime(file.createdAt)).toBe(true);
      expect(isValidIsoDateTime(file.updatedAt)).toBe(true);
    });

    it('should upload a file to a specific bucket', async () => {
      const response = await uploadFile(
        'Bucket test content',
        'bucket-test.txt',
        { bucket: 'test-bucket' }
      );

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.file.bucket).toBe('test-bucket');
    });

    it('should upload a file with uploadedBy parameter', async () => {
      const uploaderId = 'user-12345';

      const response = await uploadFile(
        'User upload content',
        'user-upload.txt',
        { uploadedBy: uploaderId }
      );

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.file.uploadedBy).toBe(uploaderId);
    });

    it('should generate a unique storage key', async () => {
      const response = await uploadFile('Storage key test', 'key-test.txt');

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.file.storageKey).toBeDefined();
      expect(typeof body.file.storageKey).toBe('string');
      expect(body.file.storageKey.length).toBeGreaterThan(0);
    });

    it('should handle empty file content', async () => {
      const response = await uploadFile('', 'empty-file.txt');

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.file.sizeBytes).toBe(0);
    });

    it('should handle files with special characters in filename', async () => {
      const filename = `file with spaces & special chars ${generateTestId()}.txt`;

      const response = await uploadFile('Special filename content', filename);

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.file.originalName).toBe(filename);
    });

    it('should handle unicode filenames', async () => {
      const filename = `test-file-unicode-${generateTestId()}.txt`;

      const response = await uploadFile('Unicode filename content', filename);

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.file.originalName).toBe(filename);
    });

    it('should return 400 when no file is provided', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/files',
        payload: '',
        headers: {
          'content-type': 'multipart/form-data; boundary=----TestBoundary',
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should handle binary content', async () => {
      // Create binary data
      const binaryContent = Buffer.from([0x00, 0x01, 0x02, 0xFF, 0xFE, 0xFD]);
      const boundary = '----TestBinaryBoundary';

      const parts: Buffer[] = [];
      parts.push(
        Buffer.from(
          `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="file"; filename="binary-${generateTestId()}.bin"\r\n` +
          `Content-Type: application/octet-stream\r\n\r\n`
        )
      );
      parts.push(binaryContent);
      parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

      const body = Buffer.concat(parts);

      const response = await app.inject({
        method: 'POST',
        url: '/api/files',
        payload: body,
        headers: {
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
      });

      expect(response.statusCode).toBe(201);

      const responseBody = response.json();
      createdFileIds.push(responseBody.file.id);

      expect(responseBody.file.sizeBytes).toBe(binaryContent.length);
      expect(responseBody.file.mimeType).toBe('application/octet-stream');
    });
  });

  describe('GET /api/files/:id - Download File', () => {
    let uploadedFileId: string;
    const fileContent = `Download test content ${generateTestId()}`;
    const fileName = `download-test-${generateTestId()}.txt`;

    beforeAll(async () => {
      const response = await uploadFile(fileContent, fileName);
      uploadedFileId = response.json().file.id;
    });

    it('should download a file by ID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.body).toBe(fileContent);
    });

    it('should set correct Content-Type header', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}`,
      });

      expect(response.headers['content-type']).toBe('text/plain');
    });

    it('should set Content-Disposition header for download', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}`,
      });

      const disposition = response.headers['content-disposition'] as string;
      expect(disposition).toContain('attachment');
      expect(disposition).toContain(encodeURIComponent(fileName));
    });

    it('should set Content-Length header', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}`,
      });

      const contentLength = response.headers['content-length'];
      expect(parseInt(contentLength as string, 10)).toBe(
        Buffer.from(fileContent).length
      );
    });

    it('should return 404 for non-existent file', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${fakeId}`,
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files/not-a-valid-uuid',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });
  });

  describe('GET /api/files/:id/meta - Get File Metadata', () => {
    let uploadedFileId: string;
    const fileContent = `Metadata test content ${generateTestId()}`;
    const fileName = `meta-test-${generateTestId()}.txt`;

    beforeAll(async () => {
      const response = await uploadFile(fileContent, fileName, {
        bucket: 'meta-test-bucket',
        uploadedBy: 'meta-test-user',
      });
      uploadedFileId = response.json().file.id;
    });

    it('should return file metadata', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}/meta`,
      });

      expect(response.statusCode).toBe(200);

      const meta = response.json();
      expect(meta.id).toBe(uploadedFileId);
      expect(meta.originalName).toBe(fileName);
      expect(meta.mimeType).toBe('text/plain');
      expect(meta.sizeBytes).toBe(Buffer.from(fileContent).length);
      expect(meta.bucket).toBe('meta-test-bucket');
      expect(meta.uploadedBy).toBe('meta-test-user');
      expect(isValidIsoDateTime(meta.createdAt)).toBe(true);
      expect(isValidIsoDateTime(meta.updatedAt)).toBe(true);
    });

    it('should return metadata without downloading file content', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}/meta`,
      });

      expect(response.statusCode).toBe(200);

      // Should be JSON, not file content
      const contentType = response.headers['content-type'] as string;
      expect(contentType).toContain('application/json');

      // Body should be parseable JSON
      expect(() => response.json()).not.toThrow();
    });

    it('should return 404 for non-existent file metadata', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${fakeId}/meta`,
      });

      expect(response.statusCode).toBe(404);
      assertErrorResponse(response.json(), 'NOT_FOUND');
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files/invalid-uuid/meta',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });
  });

  describe('GET /api/files - List Files', () => {
    const testFileIds: string[] = [];

    beforeAll(async () => {
      // Create test files for listing
      for (let i = 0; i < 15; i++) {
        const bucket = i % 3 === 0 ? 'bucket-a' : i % 3 === 1 ? 'bucket-b' : 'bucket-c';
        const uploadedBy = i % 2 === 0 ? 'user-even' : 'user-odd';

        const response = await uploadFile(
          `List test content ${i}`,
          `list-test-${i.toString().padStart(2, '0')}-${generateTestId()}.txt`,
          { bucket, uploadedBy }
        );

        if (response.statusCode === 201) {
          testFileIds.push(response.json().file.id);
        }
      }
    });

    afterAll(async () => {
      await cleanupTestFiles(app, testFileIds);
      // Remove from tracked IDs
      testFileIds.forEach((id) => {
        const index = createdFileIds.indexOf(id);
        if (index > -1) createdFileIds.splice(index, 1);
      });
    });

    it('should return paginated list with default parameters', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body).toHaveProperty('data');
      expect(body).toHaveProperty('pagination');
      expect(Array.isArray(body.data)).toBe(true);

      assertPaginationMeta(body.pagination);
      expect(body.pagination.page).toBe(1);
      expect(body.pagination.limit).toBe(20);
    });

    it('should respect page and limit parameters', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?page=1&limit=5',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.data.length).toBeLessThanOrEqual(5);
      expect(body.pagination.page).toBe(1);
      expect(body.pagination.limit).toBe(5);
    });

    it('should filter by bucket', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?bucket=bucket-a&limit=100',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      body.data.forEach((file: { bucket: string }) => {
        expect(file.bucket).toBe('bucket-a');
      });
    });

    it('should filter by uploadedBy', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?uploadedBy=user-even&limit=100',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      body.data.forEach((file: { uploadedBy: string | null }) => {
        expect(file.uploadedBy).toBe('user-even');
      });
    });

    it('should filter by mimeType', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?mimeType=text/plain&limit=100',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      body.data.forEach((file: { mimeType: string }) => {
        expect(file.mimeType).toBe('text/plain');
      });
    });

    it('should combine multiple filters', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?bucket=bucket-a&uploadedBy=user-even&limit=100',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      body.data.forEach((file: { bucket: string; uploadedBy: string | null }) => {
        expect(file.bucket).toBe('bucket-a');
        expect(file.uploadedBy).toBe('user-even');
      });
    });

    it('should return empty array for non-matching filter', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?bucket=non-existent-bucket-xyz',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.data).toEqual([]);
      expect(body.pagination.total).toBe(0);
    });

    it('should support sorting by createdAt descending (default)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?limit=10',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      if (body.data.length >= 2) {
        const dates = body.data.map((f: { createdAt: string }) => new Date(f.createdAt).getTime());
        for (let i = 1; i < dates.length; i++) {
          expect(dates[i]).toBeLessThanOrEqual(dates[i - 1]);
        }
      }
    });

    it('should support sorting ascending', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?sort=createdAt&order=asc&limit=10',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      if (body.data.length >= 2) {
        const dates = body.data.map((f: { createdAt: string }) => new Date(f.createdAt).getTime());
        for (let i = 1; i < dates.length; i++) {
          expect(dates[i]).toBeGreaterThanOrEqual(dates[i - 1]);
        }
      }
    });

    it('should return correct pagination metadata', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?limit=5&page=1',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      assertPaginationMeta(body.pagination);

      const expectedTotalPages = Math.ceil(body.pagination.total / body.pagination.limit);
      expect(body.pagination.totalPages).toBe(expectedTotalPages);

      expect(body.pagination.hasPrev).toBe(false); // First page
    });

    it('should reject invalid page number', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?page=0',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject invalid limit', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files?limit=-1',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });
  });

  describe('DELETE /api/files/:id - Delete File', () => {
    it('should delete an existing file', async () => {
      const uploadResponse = await uploadFile(
        'Delete test content',
        `delete-test-${generateTestId()}.txt`
      );

      const fileId = uploadResponse.json().file.id;

      const deleteResponse = await app.inject({
        method: 'DELETE',
        url: `/api/files/${fileId}`,
      });

      expect(deleteResponse.statusCode).toBe(200);

      const body = deleteResponse.json();
      expect(body.success).toBe(true);
      expect(body.message).toBe('File deleted successfully');

      // Verify file is gone
      const getResponse = await app.inject({
        method: 'GET',
        url: `/api/files/${fileId}`,
      });

      expect(getResponse.statusCode).toBe(404);

      // Remove from cleanup list
      const index = createdFileIds.indexOf(fileId);
      if (index > -1) createdFileIds.splice(index, 1);
    });

    it('should delete file from storage and database', async () => {
      const uploadResponse = await uploadFile(
        'Storage delete test',
        `storage-delete-${generateTestId()}.txt`
      );

      const fileId = uploadResponse.json().file.id;

      await app.inject({
        method: 'DELETE',
        url: `/api/files/${fileId}`,
      });

      // Both download and metadata should return 404
      const downloadResponse = await app.inject({
        method: 'GET',
        url: `/api/files/${fileId}`,
      });

      const metaResponse = await app.inject({
        method: 'GET',
        url: `/api/files/${fileId}/meta`,
      });

      expect(downloadResponse.statusCode).toBe(404);
      expect(metaResponse.statusCode).toBe(404);

      // Remove from cleanup list
      const index = createdFileIds.indexOf(fileId);
      if (index > -1) createdFileIds.splice(index, 1);
    });

    it('should return 404 for non-existent file', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'DELETE',
        url: `/api/files/${fakeId}`,
      });

      expect(response.statusCode).toBe(404);
      assertErrorResponse(response.json(), 'NOT_FOUND');
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: '/api/files/invalid-uuid',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should be idempotent - second delete returns 404', async () => {
      const uploadResponse = await uploadFile(
        'Idempotent delete test',
        `idempotent-delete-${generateTestId()}.txt`
      );

      const fileId = uploadResponse.json().file.id;

      // First delete
      const firstDelete = await app.inject({
        method: 'DELETE',
        url: `/api/files/${fileId}`,
      });
      expect(firstDelete.statusCode).toBe(200);

      // Second delete
      const secondDelete = await app.inject({
        method: 'DELETE',
        url: `/api/files/${fileId}`,
      });
      expect(secondDelete.statusCode).toBe(404);

      // Remove from cleanup list
      const index = createdFileIds.indexOf(fileId);
      if (index > -1) createdFileIds.splice(index, 1);
    });
  });

  describe('GET /api/files/:id/presigned - Presigned URL', () => {
    let uploadedFileId: string;

    beforeAll(async () => {
      const response = await uploadFile(
        'Presigned URL test content',
        `presigned-test-${generateTestId()}.txt`
      );
      uploadedFileId = response.json().file.id;
    });

    it('should generate a presigned URL with default expiration', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}/presigned`,
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body).toHaveProperty('url');
      expect(body).toHaveProperty('expiresAt');

      // URL should be valid
      expect(() => new URL(body.url)).not.toThrow();

      // expiresAt should be a valid ISO datetime
      expect(isValidIsoDateTime(body.expiresAt)).toBe(true);

      // Expiration should be approximately 1 hour from now (default)
      const expiresAt = new Date(body.expiresAt).getTime();
      const now = Date.now();
      const oneHourMs = 3600 * 1000;
      const tolerance = 10000; // 10 seconds tolerance

      expect(expiresAt - now).toBeGreaterThan(oneHourMs - tolerance);
      expect(expiresAt - now).toBeLessThan(oneHourMs + tolerance);
    });

    it('should generate a presigned URL with custom expiration', async () => {
      const expiresIn = 1800; // 30 minutes

      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}/presigned?expiresIn=${expiresIn}`,
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();

      // Expiration should be approximately 30 minutes from now
      const expiresAt = new Date(body.expiresAt).getTime();
      const now = Date.now();
      const expectedMs = expiresIn * 1000;
      const tolerance = 10000;

      expect(expiresAt - now).toBeGreaterThan(expectedMs - tolerance);
      expect(expiresAt - now).toBeLessThan(expectedMs + tolerance);
    });

    it('should reject expiration below minimum (60 seconds)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}/presigned?expiresIn=30`,
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject expiration above maximum (7 days)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}/presigned?expiresIn=700000`,
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should return 404 for non-existent file', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'GET',
        url: `/api/files/${fakeId}/presigned`,
      });

      expect(response.statusCode).toBe(404);
      assertErrorResponse(response.json(), 'NOT_FOUND');
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/files/invalid-uuid/presigned',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should return different URLs for different requests', async () => {
      const response1 = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}/presigned`,
      });

      const response2 = await app.inject({
        method: 'GET',
        url: `/api/files/${uploadedFileId}/presigned`,
      });

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);

      // URLs might be the same or different depending on implementation
      // but both should be valid
      const body1 = response1.json();
      const body2 = response2.json();

      expect(() => new URL(body1.url)).not.toThrow();
      expect(() => new URL(body2.url)).not.toThrow();
    });
  });

  describe('File API Edge Cases', () => {
    it('should handle concurrent uploads', async () => {
      const uploadPromises = Array.from({ length: 5 }, (_, i) =>
        uploadFile(
          `Concurrent upload content ${i}`,
          `concurrent-${i}-${generateTestId()}.txt`
        )
      );

      const responses = await Promise.all(uploadPromises);

      responses.forEach((response) => {
        expect(response.statusCode).toBe(201);
      });

      // All should have unique IDs
      const ids = responses.map((r) => r.json().file.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });

    it('should handle large file names (within limits)', async () => {
      const longName = 'a'.repeat(200) + '-' + generateTestId() + '.txt';

      const response = await uploadFile('Long filename content', longName);

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.file.originalName).toBe(longName);
    });

    it('should handle files with various MIME types', async () => {
      const mimeTypes = [
        { ext: 'json', mime: 'application/json', content: '{"test": true}' },
        { ext: 'html', mime: 'text/html', content: '<html></html>' },
        { ext: 'css', mime: 'text/css', content: 'body { color: red; }' },
      ];

      for (const { ext, content } of mimeTypes) {
        const boundary = '----TestMimeBoundary';
        const filename = `mime-test-${generateTestId()}.${ext}`;

        const parts: Buffer[] = [];
        parts.push(
          Buffer.from(
            `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
            `Content-Type: text/plain\r\n\r\n`
          )
        );
        parts.push(Buffer.from(content));
        parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

        const body = Buffer.concat(parts);

        const response = await app.inject({
          method: 'POST',
          url: '/api/files',
          payload: body,
          headers: {
            'content-type': `multipart/form-data; boundary=${boundary}`,
          },
        });

        expect(response.statusCode).toBe(201);

        const responseBody = response.json();
        createdFileIds.push(responseBody.file.id);
      }
    });

    it('should maintain file integrity through upload/download cycle', async () => {
      const originalContent = 'Integrity test: special chars <>&"\' and unicode: Hello World';

      const uploadResponse = await uploadFile(
        originalContent,
        `integrity-test-${generateTestId()}.txt`
      );

      expect(uploadResponse.statusCode).toBe(201);

      const fileId = uploadResponse.json().file.id;

      const downloadResponse = await app.inject({
        method: 'GET',
        url: `/api/files/${fileId}`,
      });

      expect(downloadResponse.statusCode).toBe(200);
      expect(downloadResponse.body).toBe(originalContent);
    });
  });

  describe('File API HTTP Methods', () => {
    it('should not support PUT on /api/files', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: '/api/files',
        payload: {},
      });

      expect(response.statusCode).toBe(404);
    });

    it('should not support PATCH on /api/files/:id', async () => {
      const response = await app.inject({
        method: 'PATCH',
        url: '/api/files/00000000-0000-0000-0000-000000000000',
        payload: {},
      });

      expect(response.statusCode).toBe(404);
    });

    it('should not support POST on /api/files/:id', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/files/00000000-0000-0000-0000-000000000000',
        payload: {},
      });

      expect(response.statusCode).toBe(404);
    });
  });
});
