/**
 * Resource Service
 *
 * Business logic for CRUD operations on generic resources.
 * Resources are flexible entities with type-based categorization
 * and arbitrary JSONB data storage.
 *
 * Design decisions:
 * - Framework agnostic: No Fastify-specific code
 * - JSONB merge on update: Preserves existing data fields not in update
 * - ILIKE search: Case-insensitive search across name and description
 */

import { Kysely } from 'kysely';
import type { Database, ResourceRow, NewResource, ResourceUpdate } from '../db/types.js';
import type { Resource } from '../schemas/resource.schemas.js';
import type { PaginationMeta } from '../schemas/common.schemas.js';
import { NotFoundError, DatabaseError, ValidationError } from '../utils/errors.js';

// =============================================================================
// Types
// =============================================================================

export interface ListResourcesParams {
  db: Kysely<Database>;
  page: number;
  limit: number;
  sort?: string;
  order?: 'asc' | 'desc';
  type?: string;
  status?: string;
  search?: string;
}

export interface CreateResourceInput {
  type: string;
  name: string;
  description?: string;
  data?: Record<string, unknown>;
  status?: string;
}

export interface UpdateResourceInput {
  type?: string;
  name?: string;
  description?: string | null;
  data?: Record<string, unknown>;
  status?: string;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Transforms a database row (snake_case) to API response format (camelCase).
 * Handles date serialization to ISO strings.
 */
function toResourceResponse(row: ResourceRow): Resource {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    description: row.description,
    data: row.data,
    status: row.status,
    createdAt: row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at),
    updatedAt: row.updated_at instanceof Date
      ? row.updated_at.toISOString()
      : String(row.updated_at),
  };
}

/**
 * Calculates pagination metadata from query results.
 */
function calculatePagination(page: number, limit: number, total: number): PaginationMeta {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

/**
 * Maps camelCase sort field to snake_case database column.
 * Returns default for invalid fields.
 */
function mapSortField(field: string | undefined): string {
  const fieldMap: Record<string, string> = {
    id: 'id',
    type: 'type',
    name: 'name',
    description: 'description',
    status: 'status',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  };
  return fieldMap[field ?? ''] ?? 'created_at';
}

// =============================================================================
// Service Implementation
// =============================================================================

/**
 * Lists resources with pagination and optional filters.
 *
 * Filtering:
 * - type: Exact match on resource type
 * - status: Exact match on status
 * - search: Case-insensitive partial match in name OR description
 *
 * @param params - Query parameters including pagination and filters
 * @returns Paginated list of resources
 */
async function listResources(params: ListResourcesParams): Promise<{ data: Resource[]; pagination: PaginationMeta }> {
  const { db, page, limit, sort, order = 'desc', type, status, search } = params;

  try {
    // Build base query
    let query = db.selectFrom('resources');

    // Apply filters
    if (type) {
      query = query.where('type', '=', type);
    }
    if (status) {
      query = query.where('status', '=', status);
    }
    if (search) {
      // Case-insensitive search in name and description
      // Using ILIKE for PostgreSQL case-insensitive matching
      const searchPattern = `%${search}%`;
      query = query.where((eb) =>
        eb.or([
          eb('name', 'ilike', searchPattern),
          eb('description', 'ilike', searchPattern),
        ])
      );
    }

    // Get total count for pagination
    const countResult = await query
      .select(db.fn.count<number>('id').as('count'))
      .executeTakeFirst();
    const total = Number(countResult?.count ?? 0);

    // Get paginated results
    const sortColumn = mapSortField(sort);
    const offset = (page - 1) * limit;

    const rows = await query
      .selectAll()
      .orderBy(sortColumn as keyof ResourceRow, order)
      .limit(limit)
      .offset(offset)
      .execute();

    return {
      data: rows.map(toResourceResponse),
      pagination: calculatePagination(page, limit, total),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to list resources: ${message}`);
  }
}

/**
 * Retrieves a resource by ID.
 *
 * @param db - Database instance
 * @param id - Resource UUID
 * @returns Resource data
 * @throws NotFoundError if resource doesn't exist
 */
async function getResource(db: Kysely<Database>, id: string): Promise<Resource> {
  try {
    const row = await db
      .selectFrom('resources')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    if (!row) {
      throw new NotFoundError('Resource', id);
    }

    return toResourceResponse(row);
  } catch (error) {
    // Re-throw NotFoundError as-is
    if (error instanceof NotFoundError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to get resource: ${message}`);
  }
}

/**
 * Creates a new resource.
 *
 * @param db - Database instance
 * @param data - Resource creation data
 * @returns Created resource
 */
async function createResource(db: Kysely<Database>, data: CreateResourceInput): Promise<Resource> {
  // Validate required fields
  if (!data.type || data.type.trim().length === 0) {
    throw new ValidationError('Resource type is required');
  }
  if (!data.name || data.name.trim().length === 0) {
    throw new ValidationError('Resource name is required');
  }

  try {
    const newResource: NewResource = {
      type: data.type.trim(),
      name: data.name.trim(),
      description: data.description?.trim() ?? null,
      data: data.data ?? {},
      status: data.status ?? 'active',
    };

    const row = await db
      .insertInto('resources')
      .values(newResource)
      .returningAll()
      .executeTakeFirstOrThrow();

    return toResourceResponse(row);
  } catch (error) {
    // Handle unique constraint violations or other DB errors
    if (error instanceof ValidationError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to create resource: ${message}`);
  }
}

/**
 * Updates an existing resource.
 *
 * Key behavior:
 * - Only provided fields are updated (PATCH semantics)
 * - The `data` JSONB field is MERGED, not replaced
 *   - Existing keys not in update are preserved
 *   - Keys in update overwrite existing keys
 *   - To delete a key, set it to null in the update
 *
 * @param db - Database instance
 * @param id - Resource UUID
 * @param data - Fields to update
 * @returns Updated resource
 * @throws NotFoundError if resource doesn't exist
 */
async function updateResource(
  db: Kysely<Database>,
  id: string,
  data: UpdateResourceInput
): Promise<Resource> {
  // First verify the resource exists
  const existing = await getResource(db, id);

  // Build update object only with provided fields
  const update: ResourceUpdate = {};

  if (data.type !== undefined) {
    if (data.type.trim().length === 0) {
      throw new ValidationError('Resource type cannot be empty');
    }
    update.type = data.type.trim();
  }
  if (data.name !== undefined) {
    if (data.name.trim().length === 0) {
      throw new ValidationError('Resource name cannot be empty');
    }
    update.name = data.name.trim();
  }
  if (data.description !== undefined) {
    // Allow null to clear the description
    update.description = data.description === null ? null : data.description.trim();
  }
  if (data.status !== undefined) {
    update.status = data.status;
  }

  // Handle JSONB merge for data field
  // Merge incoming data with existing data, preserving keys not in update
  if (data.data !== undefined) {
    const mergedData = { ...existing.data, ...data.data };
    // Remove keys explicitly set to null (allows deletion)
    for (const [key, value] of Object.entries(mergedData)) {
      if (value === null) {
        delete mergedData[key];
      }
    }
    update.data = mergedData;
  }

  // If nothing to update, return existing resource
  if (Object.keys(update).length === 0) {
    return existing;
  }

  try {
    const row = await db
      .updateTable('resources')
      .set(update)
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst();

    if (!row) {
      // Shouldn't happen since we verified existence above
      throw new NotFoundError('Resource', id);
    }

    return toResourceResponse(row);
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ValidationError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to update resource: ${message}`);
  }
}

/**
 * Deletes a resource by ID.
 *
 * @param db - Database instance
 * @param id - Resource UUID
 * @throws NotFoundError if resource doesn't exist
 */
async function deleteResource(db: Kysely<Database>, id: string): Promise<void> {
  try {
    const result = await db
      .deleteFrom('resources')
      .where('id', '=', id)
      .executeTakeFirst();

    // Check if anything was actually deleted
    if (!result.numDeletedRows || result.numDeletedRows === 0n) {
      throw new NotFoundError('Resource', id);
    }
  } catch (error) {
    if (error instanceof NotFoundError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to delete resource: ${message}`);
  }
}

/**
 * Deletes multiple resources in a single operation.
 *
 * Behavior:
 * - Deletes all resources with matching IDs
 * - Returns count of successfully deleted resources
 * - Does not throw if some IDs don't exist (idempotent behavior)
 *
 * @param db - Database instance
 * @param ids - Array of resource UUIDs
 * @returns Object with count of deleted resources
 */
async function bulkDeleteResources(
  db: Kysely<Database>,
  ids: string[]
): Promise<{ deleted: number }> {
  if (ids.length === 0) {
    return { deleted: 0 };
  }

  // Validate that all IDs are provided
  const validIds = ids.filter((id) => id && id.trim().length > 0);
  if (validIds.length !== ids.length) {
    throw new ValidationError('All resource IDs must be non-empty strings');
  }

  try {
    const result = await db
      .deleteFrom('resources')
      .where('id', 'in', validIds)
      .executeTakeFirst();

    const deleted = Number(result.numDeletedRows ?? 0);
    return { deleted };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    throw new DatabaseError(`Failed to bulk delete resources: ${message}`);
  }
}

// =============================================================================
// Service Export
// =============================================================================

/**
 * Resource service object with all resource operations.
 * Export as object with methods for easier mocking and testing.
 */
export const resourceService = {
  listResources,
  getResource,
  createResource,
  updateResource,
  deleteResource,
  bulkDeleteResources,
};

// Also export individual functions for flexibility
export {
  listResources,
  getResource,
  createResource,
  updateResource,
  deleteResource,
  bulkDeleteResources,
  toResourceResponse,
  calculatePagination,
};
