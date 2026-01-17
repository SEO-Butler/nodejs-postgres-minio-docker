/**
 * Integration Tests: Resource CRUD API
 *
 * Tests all resource endpoints:
 * - GET /api/resources - List resources with pagination and filtering
 * - POST /api/resources - Create a new resource
 * - GET /api/resources/:id - Get a single resource
 * - PUT /api/resources/:id - Update a resource
 * - DELETE /api/resources/:id - Delete a resource
 * - POST /api/resources/bulk-delete - Bulk delete resources
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import {
  createTestApp,
  closeTestApp,
  createTestResourceData,
  generateTestId,
  cleanupTestResources,
  assertErrorResponse,
  assertPaginationMeta,
  isValidUuid,
  isValidIsoDateTime,
} from './setup.js';

describe('Resource CRUD API', () => {
  let app: FastifyInstance;
  const createdResourceIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    // Clean up any remaining test resources
    await cleanupTestResources(app, createdResourceIds);
    await closeTestApp(app);
  });

  // Helper to create a resource and track it for cleanup
  async function createResource(data?: Partial<{
    type: string;
    name: string;
    description: string;
    data: Record<string, unknown>;
    status: string;
  }>) {
    const resourceData = createTestResourceData(data);
    const response = await app.inject({
      method: 'POST',
      url: '/api/resources',
      payload: resourceData,
    });

    if (response.statusCode === 201) {
      const body = response.json();
      createdResourceIds.push(body.resource.id);
    }

    return response;
  }

  describe('POST /api/resources - Create Resource', () => {
    it('should create a resource with required fields only', async () => {
      const resourceData = {
        type: 'minimal-type',
        name: `Minimal Resource ${generateTestId()}`,
      };

      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: resourceData,
      });

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body).toHaveProperty('resource');

      const { resource } = body;
      createdResourceIds.push(resource.id);

      expect(isValidUuid(resource.id)).toBe(true);
      expect(resource.type).toBe(resourceData.type);
      expect(resource.name).toBe(resourceData.name);
      expect(resource.description).toBeNull();
      expect(resource.data).toEqual({});
      expect(resource.status).toBe('active'); // Default status
      expect(isValidIsoDateTime(resource.createdAt)).toBe(true);
      expect(isValidIsoDateTime(resource.updatedAt)).toBe(true);
    });

    it('should create a resource with all fields', async () => {
      const resourceData = {
        type: 'full-type',
        name: `Full Resource ${generateTestId()}`,
        description: 'A complete resource with all fields',
        data: {
          key1: 'value1',
          key2: 123,
          nested: { a: 1, b: 2 },
        },
        status: 'pending',
      };

      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: resourceData,
      });

      expect(response.statusCode).toBe(201);

      const body = response.json();
      const { resource } = body;
      createdResourceIds.push(resource.id);

      expect(resource.type).toBe(resourceData.type);
      expect(resource.name).toBe(resourceData.name);
      expect(resource.description).toBe(resourceData.description);
      expect(resource.data).toEqual(resourceData.data);
      expect(resource.status).toBe(resourceData.status);
    });

    it('should create a resource with empty data object', async () => {
      const resourceData = {
        type: 'empty-data-type',
        name: `Empty Data Resource ${generateTestId()}`,
        data: {},
      };

      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: resourceData,
      });

      expect(response.statusCode).toBe(201);

      const body = response.json();
      createdResourceIds.push(body.resource.id);
      expect(body.resource.data).toEqual({});
    });

    it('should reject creation without required type field', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: {
          name: 'Missing Type Resource',
        },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject creation without required name field', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: {
          type: 'missing-name-type',
        },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject creation with empty type', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: {
          type: '',
          name: 'Resource with empty type',
        },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject creation with empty name', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: {
          type: 'valid-type',
          name: '',
        },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject creation with type exceeding max length (63 chars)', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: {
          type: 'a'.repeat(64),
          name: 'Resource with long type',
        },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject creation with name exceeding max length (255 chars)', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: {
          type: 'valid-type',
          name: 'a'.repeat(256),
        },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject creation with empty payload', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources',
        payload: {},
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should handle complex nested data structures', async () => {
      const complexData = {
        array: [1, 2, 3, 'four', { five: 5 }],
        nested: {
          level1: {
            level2: {
              level3: 'deep value',
            },
          },
        },
        boolean: true,
        nullValue: null,
        number: 42.5,
      };

      const response = await createResource({
        type: 'complex-data',
        name: `Complex Data Resource ${generateTestId()}`,
        data: complexData,
      });

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.resource.data).toEqual(complexData);
    });
  });

  describe('GET /api/resources/:id - Get Single Resource', () => {
    let existingResourceId: string;

    beforeEach(async () => {
      const response = await createResource({
        type: 'get-test',
        name: `Get Test Resource ${generateTestId()}`,
        description: 'Resource for get tests',
        data: { testKey: 'testValue' },
      });

      existingResourceId = response.json().resource.id;
    });

    it('should return a single resource by ID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/resources/${existingResourceId}`,
      });

      expect(response.statusCode).toBe(200);

      const resource = response.json();
      expect(resource.id).toBe(existingResourceId);
      expect(resource.type).toBe('get-test');
      expect(resource.description).toBe('Resource for get tests');
      expect(resource.data).toEqual({ testKey: 'testValue' });
    });

    it('should return 404 for non-existent resource', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'GET',
        url: `/api/resources/${fakeId}`,
      });

      expect(response.statusCode).toBe(404);
      assertErrorResponse(response.json(), 'NOT_FOUND');
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources/not-a-valid-uuid',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should return 400 for partial UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources/12345678-1234',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });
  });

  describe('GET /api/resources - List Resources', () => {
    const testResources: string[] = [];

    beforeAll(async () => {
      // Create test resources for listing tests
      for (let i = 0; i < 25; i++) {
        const type = i % 3 === 0 ? 'type-a' : i % 3 === 1 ? 'type-b' : 'type-c';
        const status = i % 2 === 0 ? 'active' : 'inactive';

        const response = await createResource({
          type,
          name: `List Test Resource ${i.toString().padStart(2, '0')}`,
          description: i % 2 === 0 ? `Description ${i}` : undefined,
          status,
        });

        if (response.statusCode === 201) {
          testResources.push(response.json().resource.id);
        }
      }
    });

    afterAll(async () => {
      await cleanupTestResources(app, testResources);
      // Remove from tracked IDs
      testResources.forEach((id) => {
        const index = createdResourceIds.indexOf(id);
        if (index > -1) createdResourceIds.splice(index, 1);
      });
    });

    it('should return paginated list with default parameters', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources',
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

    it('should respect page parameter', async () => {
      const response1 = await app.inject({
        method: 'GET',
        url: '/api/resources?page=1&limit=10',
      });

      const response2 = await app.inject({
        method: 'GET',
        url: '/api/resources?page=2&limit=10',
      });

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);

      const body1 = response1.json();
      const body2 = response2.json();

      expect(body1.pagination.page).toBe(1);
      expect(body2.pagination.page).toBe(2);

      // Different pages should have different resources
      if (body1.data.length > 0 && body2.data.length > 0) {
        const ids1 = body1.data.map((r: { id: string }) => r.id);
        const ids2 = body2.data.map((r: { id: string }) => r.id);
        const overlap = ids1.filter((id: string) => ids2.includes(id));
        expect(overlap.length).toBe(0);
      }
    });

    it('should respect limit parameter', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?limit=5',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.data.length).toBeLessThanOrEqual(5);
      expect(body.pagination.limit).toBe(5);
    });

    it('should cap limit at maximum (100)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?limit=200',
      });

      // Should either reject or cap - depends on implementation
      // Based on schema, it should reject values > 100
      expect([200, 400]).toContain(response.statusCode);

      if (response.statusCode === 200) {
        const body = response.json();
        expect(body.pagination.limit).toBeLessThanOrEqual(100);
      }
    });

    it('should filter by type', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?type=type-a&limit=100',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      body.data.forEach((resource: { type: string }) => {
        expect(resource.type).toBe('type-a');
      });
    });

    it('should filter by status', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?status=active&limit=100',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      body.data.forEach((resource: { status: string }) => {
        expect(resource.status).toBe('active');
      });
    });

    it('should filter by type and status combined', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?type=type-a&status=active&limit=100',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      body.data.forEach((resource: { type: string; status: string }) => {
        expect(resource.type).toBe('type-a');
        expect(resource.status).toBe('active');
      });
    });

    it('should search by name (case-insensitive)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?search=list test&limit=100',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.data.length).toBeGreaterThan(0);
    });

    it('should return empty array for non-matching filter', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?type=non-existent-type-xyz',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.data).toEqual([]);
      expect(body.pagination.total).toBe(0);
    });

    it('should support sorting by createdAt descending (default)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?limit=10',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      if (body.data.length >= 2) {
        const dates = body.data.map((r: { createdAt: string }) => new Date(r.createdAt).getTime());
        for (let i = 1; i < dates.length; i++) {
          expect(dates[i]).toBeLessThanOrEqual(dates[i - 1]);
        }
      }
    });

    it('should support sorting ascending', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?sort=createdAt&order=asc&limit=10',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      if (body.data.length >= 2) {
        const dates = body.data.map((r: { createdAt: string }) => new Date(r.createdAt).getTime());
        for (let i = 1; i < dates.length; i++) {
          expect(dates[i]).toBeGreaterThanOrEqual(dates[i - 1]);
        }
      }
    });

    it('should return correct pagination metadata', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?limit=5&page=1',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      assertPaginationMeta(body.pagination);

      // Total pages calculation
      const expectedTotalPages = Math.ceil(body.pagination.total / body.pagination.limit);
      expect(body.pagination.totalPages).toBe(expectedTotalPages);

      // hasNext/hasPrev logic
      expect(body.pagination.hasPrev).toBe(false); // First page
      if (body.pagination.totalPages > 1) {
        expect(body.pagination.hasNext).toBe(true);
      }
    });

    it('should set hasPrev=true on subsequent pages', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?limit=5&page=2',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.pagination.hasPrev).toBe(true);
    });

    it('should return empty data for page beyond total', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?page=9999',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.data).toEqual([]);
    });

    it('should reject invalid page number (0)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?page=0',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject negative page number', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?page=-1',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject invalid limit (0)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?limit=0',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject non-numeric page', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/resources?page=abc',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });
  });

  describe('PUT /api/resources/:id - Update Resource', () => {
    let resourceToUpdate: string;

    beforeEach(async () => {
      const response = await createResource({
        type: 'update-test',
        name: `Update Test Resource ${generateTestId()}`,
        description: 'Original description',
        data: { original: true, count: 1 },
        status: 'active',
      });

      resourceToUpdate = response.json().resource.id;
    });

    it('should update resource name', async () => {
      const newName = `Updated Name ${generateTestId()}`;

      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { name: newName },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.resource.name).toBe(newName);
      expect(body.resource.type).toBe('update-test'); // Unchanged
    });

    it('should update resource type', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { type: 'updated-type' },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.resource.type).toBe('updated-type');
    });

    it('should update resource description', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { description: 'Updated description' },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.resource.description).toBe('Updated description');
    });

    it('should clear description when set to null', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { description: null },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.resource.description).toBeNull();
    });

    it('should update resource status', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { status: 'inactive' },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.resource.status).toBe('inactive');
    });

    it('should merge data object (not replace)', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { data: { newKey: 'newValue', count: 2 } },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      // Data should be merged: original keys preserved, new keys added, overlapping keys updated
      expect(body.resource.data).toEqual({
        original: true,
        newKey: 'newValue',
        count: 2,
      });
    });

    it('should update multiple fields at once', async () => {
      const updates = {
        name: `Multi Update ${generateTestId()}`,
        description: 'Multi-field update',
        status: 'archived',
      };

      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: updates,
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.resource.name).toBe(updates.name);
      expect(body.resource.description).toBe(updates.description);
      expect(body.resource.status).toBe(updates.status);
    });

    it('should update the updatedAt timestamp', async () => {
      // Get original
      const original = await app.inject({
        method: 'GET',
        url: `/api/resources/${resourceToUpdate}`,
      });

      const originalUpdatedAt = original.json().updatedAt;

      // Wait a moment
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Update
      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { name: `Timestamp Test ${generateTestId()}` },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(new Date(body.resource.updatedAt).getTime()).toBeGreaterThan(
        new Date(originalUpdatedAt).getTime()
      );
    });

    it('should return 404 for non-existent resource', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${fakeId}`,
        payload: { name: 'Does not matter' },
      });

      expect(response.statusCode).toBe(404);
      assertErrorResponse(response.json(), 'NOT_FOUND');
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: '/api/resources/not-valid',
        payload: { name: 'Does not matter' },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject empty type in update', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { type: '' },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject empty name in update', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: { name: '' },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should allow update with empty payload (no-op)', async () => {
      const original = await app.inject({
        method: 'GET',
        url: `/api/resources/${resourceToUpdate}`,
      });

      const response = await app.inject({
        method: 'PUT',
        url: `/api/resources/${resourceToUpdate}`,
        payload: {},
      });

      // Should succeed but not change anything except updatedAt
      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.resource.type).toBe(original.json().type);
      expect(body.resource.name).toBe(original.json().name);
    });
  });

  describe('DELETE /api/resources/:id - Delete Resource', () => {
    it('should delete an existing resource', async () => {
      const createResponse = await createResource({
        type: 'delete-test',
        name: `Delete Test Resource ${generateTestId()}`,
      });

      const resourceId = createResponse.json().resource.id;

      const deleteResponse = await app.inject({
        method: 'DELETE',
        url: `/api/resources/${resourceId}`,
      });

      expect(deleteResponse.statusCode).toBe(200);

      const body = deleteResponse.json();
      expect(body.success).toBe(true);
      expect(body.message).toBe('Resource deleted successfully');

      // Verify it's gone
      const getResponse = await app.inject({
        method: 'GET',
        url: `/api/resources/${resourceId}`,
      });

      expect(getResponse.statusCode).toBe(404);

      // Remove from cleanup list since it's already deleted
      const index = createdResourceIds.indexOf(resourceId);
      if (index > -1) createdResourceIds.splice(index, 1);
    });

    it('should return 404 for non-existent resource', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'DELETE',
        url: `/api/resources/${fakeId}`,
      });

      expect(response.statusCode).toBe(404);
      assertErrorResponse(response.json(), 'NOT_FOUND');
    });

    it('should return 400 for invalid UUID format', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: '/api/resources/invalid-uuid',
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should be idempotent - second delete returns 404', async () => {
      const createResponse = await createResource({
        type: 'idempotent-test',
        name: `Idempotent Delete Test ${generateTestId()}`,
      });

      const resourceId = createResponse.json().resource.id;

      // First delete
      const firstDelete = await app.inject({
        method: 'DELETE',
        url: `/api/resources/${resourceId}`,
      });
      expect(firstDelete.statusCode).toBe(200);

      // Second delete
      const secondDelete = await app.inject({
        method: 'DELETE',
        url: `/api/resources/${resourceId}`,
      });
      expect(secondDelete.statusCode).toBe(404);

      // Remove from cleanup list
      const index = createdResourceIds.indexOf(resourceId);
      if (index > -1) createdResourceIds.splice(index, 1);
    });
  });

  describe('POST /api/resources/bulk-delete - Bulk Delete Resources', () => {
    it('should delete multiple resources at once', async () => {
      const ids: string[] = [];

      // Create test resources
      for (let i = 0; i < 5; i++) {
        const response = await createResource({
          type: 'bulk-delete-test',
          name: `Bulk Delete Test ${i} ${generateTestId()}`,
        });
        ids.push(response.json().resource.id);
      }

      const response = await app.inject({
        method: 'POST',
        url: '/api/resources/bulk-delete',
        payload: { ids },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.success).toBe(true);
      expect(body.deleted).toBe(5);

      // Verify all are deleted
      for (const id of ids) {
        const getResponse = await app.inject({
          method: 'GET',
          url: `/api/resources/${id}`,
        });
        expect(getResponse.statusCode).toBe(404);

        // Remove from cleanup list
        const index = createdResourceIds.indexOf(id);
        if (index > -1) createdResourceIds.splice(index, 1);
      }
    });

    it('should return count of actually deleted resources', async () => {
      const createResponse = await createResource({
        type: 'bulk-count-test',
        name: `Bulk Count Test ${generateTestId()}`,
      });

      const existingId = createResponse.json().resource.id;
      const fakeId = '00000000-0000-0000-0000-000000000000';

      const response = await app.inject({
        method: 'POST',
        url: '/api/resources/bulk-delete',
        payload: { ids: [existingId, fakeId] },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.success).toBe(true);
      // Only 1 should be deleted (the existing one)
      expect(body.deleted).toBe(1);

      // Remove from cleanup list
      const index = createdResourceIds.indexOf(existingId);
      if (index > -1) createdResourceIds.splice(index, 1);
    });

    it('should handle empty array gracefully', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources/bulk-delete',
        payload: { ids: [] },
      });

      // Should reject empty array based on schema (minItems: 1)
      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject invalid UUIDs in array', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/resources/bulk-delete',
        payload: { ids: ['invalid-uuid', 'another-invalid'] },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should reject when ids array exceeds max (100)', async () => {
      const ids = Array.from({ length: 101 }, (_, i) =>
        `00000000-0000-0000-0000-${i.toString().padStart(12, '0')}`
      );

      const response = await app.inject({
        method: 'POST',
        url: '/api/resources/bulk-delete',
        payload: { ids },
      });

      expect(response.statusCode).toBe(400);
      assertErrorResponse(response.json(), 'VALIDATION_ERROR');
    });

    it('should handle all non-existent IDs (deleted = 0)', async () => {
      const fakeIds = [
        '00000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000002',
        '00000000-0000-0000-0000-000000000003',
      ];

      const response = await app.inject({
        method: 'POST',
        url: '/api/resources/bulk-delete',
        payload: { ids: fakeIds },
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.success).toBe(true);
      expect(body.deleted).toBe(0);
    });
  });

  describe('Resource API Edge Cases', () => {
    it('should handle concurrent creates without collision', async () => {
      const createPromises = Array.from({ length: 5 }, (_, i) =>
        createResource({
          type: 'concurrent-test',
          name: `Concurrent Test ${i} ${generateTestId()}`,
        })
      );

      const responses = await Promise.all(createPromises);

      responses.forEach((response) => {
        expect(response.statusCode).toBe(201);
      });

      // All should have unique IDs
      const ids = responses.map((r) => r.json().resource.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });

    it('should handle special characters in name', async () => {
      const specialName = "Test <script>alert('xss')</script> & more";

      const response = await createResource({
        type: 'special-chars',
        name: specialName,
      });

      expect(response.statusCode).toBe(201);

      const body = response.json();
      // Name should be stored as-is (sanitization is up to the consumer)
      expect(body.resource.name).toBe(specialName);
    });

    it('should handle unicode in name and description', async () => {
      const unicodeData = {
        type: 'unicode-test',
        name: 'Test Resource with unicode: cafe cafe, emoji: heart, chinese: zhong wen',
        description: 'Description with symbols: TM, c, yen, (R)',
      };

      const response = await createResource(unicodeData);

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body.resource.name).toBe(unicodeData.name);
      expect(body.resource.description).toBe(unicodeData.description);
    });

    it('should handle large data objects', async () => {
      const largeData: Record<string, string> = {};
      for (let i = 0; i < 100; i++) {
        largeData[`key_${i}`] = 'x'.repeat(100);
      }

      const response = await createResource({
        type: 'large-data',
        name: `Large Data Resource ${generateTestId()}`,
        data: largeData,
      });

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(Object.keys(body.resource.data).length).toBe(100);
    });
  });
});
