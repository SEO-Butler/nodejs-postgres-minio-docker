/**
 * Resource API Routes
 *
 * Handles CRUD operations for generic resources.
 * Resources are flexible entities with type-based categorization
 * and arbitrary JSONB data storage.
 *
 * All routes are prefixed with /api/resources when registered.
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { resourceService } from '../services/index.js';
import {
  IdParamSchema,
  ListResourcesQuerySchema,
  CreateResourceBodySchema,
  UpdateResourceBodySchema,
  BulkResourceIdsSchema,
  ListResourcesResponseSchema,
  GetResourceResponseSchema,
  CreateResourceResponseSchema,
  UpdateResourceResponseSchema,
  DeleteResourceResponseSchema,
  BulkDeleteResponseSchema,
  type IdParam,
  type ListResourcesQuery,
  type CreateResourceBody,
  type UpdateResourceBody,
  type BulkResourceIds,
} from '../schemas/index.js';

const resourcesRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  /**
   * GET / - List resources with pagination and filtering
   *
   * Query params:
   * - page: Page number (default: 1)
   * - limit: Items per page (default: 20, max: 100)
   * - sort: Field to sort by
   * - order: Sort direction ('asc' | 'desc')
   * - type: Filter by resource type
   * - status: Filter by status
   * - search: Search in name and description (case-insensitive)
   */
  fastify.get<{
    Querystring: ListResourcesQuery;
  }>('/', {
    schema: {
      querystring: ListResourcesQuerySchema,
      response: {
        200: ListResourcesResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { page = 1, limit = 20, sort, order, type, status, search } = request.query;

    const result = await resourceService.listResources({
      db: fastify.db,
      page,
      limit,
      sort,
      order,
      type,
      status,
      search,
    });

    return reply.send(result);
  });

  /**
   * POST / - Create a new resource
   *
   * Body:
   * - type: Resource type for categorization (required)
   * - name: Human-readable name (required)
   * - description: Optional description
   * - data: Arbitrary JSON data (defaults to empty object)
   * - status: Initial status (defaults to 'active')
   */
  fastify.post<{
    Body: CreateResourceBody;
  }>('/', {
    schema: {
      body: CreateResourceBodySchema,
      response: {
        201: CreateResourceResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { type, name, description, data, status } = request.body;

    const resource = await resourceService.createResource(fastify.db, {
      type,
      name,
      description,
      data,
      status,
    });

    return reply.code(201).send({ resource });
  });

  /**
   * GET /:id - Get a single resource by ID
   *
   * Returns the complete resource data including all JSONB fields.
   */
  fastify.get<{
    Params: IdParam;
  }>('/:id', {
    schema: {
      params: IdParamSchema,
      response: {
        200: GetResourceResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params;

    const resource = await resourceService.getResource(fastify.db, id);

    return reply.send(resource);
  });

  /**
   * PUT /:id - Update an existing resource
   *
   * Uses PATCH semantics - only provided fields are updated.
   * The `data` JSONB field is MERGED, not replaced:
   * - Existing keys not in update are preserved
   * - Keys in update overwrite existing keys
   * - To delete a key, set it to null in the update
   *
   * Body (all optional):
   * - type: Update resource type
   * - name: Update name
   * - description: Update description (null to clear)
   * - data: Merge with existing data object
   * - status: Update status
   */
  fastify.put<{
    Params: IdParam;
    Body: UpdateResourceBody;
  }>('/:id', {
    schema: {
      params: IdParamSchema,
      body: UpdateResourceBodySchema,
      response: {
        200: UpdateResourceResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params;
    const { type, name, description, data, status } = request.body;

    const resource = await resourceService.updateResource(fastify.db, id, {
      type,
      name,
      description,
      data,
      status,
    });

    return reply.send({ resource });
  });

  /**
   * DELETE /:id - Delete a resource
   *
   * Permanently removes the resource from the database.
   * This operation cannot be undone.
   */
  fastify.delete<{
    Params: IdParam;
  }>('/:id', {
    schema: {
      params: IdParamSchema,
      response: {
        200: DeleteResourceResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params;

    await resourceService.deleteResource(fastify.db, id);

    return reply.send({
      success: true,
      message: 'Resource deleted successfully',
    });
  });

  /**
   * POST /bulk-delete - Delete multiple resources
   *
   * Deletes all resources with the provided IDs in a single operation.
   * Does not throw if some IDs don't exist (idempotent behavior).
   *
   * Body:
   * - ids: Array of resource UUIDs (min: 1, max: 100)
   *
   * Returns the count of successfully deleted resources.
   */
  fastify.post<{
    Body: BulkResourceIds;
  }>('/bulk-delete', {
    schema: {
      body: BulkResourceIdsSchema,
      response: {
        200: BulkDeleteResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { ids } = request.body;

    const result = await resourceService.bulkDeleteResources(fastify.db, ids);

    return reply.send({
      success: true,
      deleted: result.deleted,
    });
  });
};

export default resourcesRoutes;
