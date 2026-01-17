/**
 * TypeBox schemas for generic resource operations.
 * Provides a flexible schema for managing arbitrary typed resources.
 */

import { Type, Static } from '@sinclair/typebox';
import { PaginationMetaSchema, PaginationQuerySchema } from './common.schemas.js';

// =============================================================================
// Resource Entity Schema
// =============================================================================

/**
 * Resource status enum values.
 * Define allowed status values for type safety and documentation.
 */
export const ResourceStatusSchema = Type.Union([
  Type.Literal('active'),
  Type.Literal('inactive'),
  Type.Literal('pending'),
  Type.Literal('archived'),
  Type.Literal('deleted'),
]);
export type ResourceStatus = Static<typeof ResourceStatusSchema>;

/**
 * Complete resource entity schema as stored in the database.
 * Resources are flexible entities with type-based categorization and arbitrary data.
 *
 * Use cases:
 * - Configuration objects
 * - User-defined entities
 * - Dynamic content types
 * - Plugin/extension data
 */
export const ResourceSchema = Type.Object({
  /** Unique identifier for the resource */
  id: Type.String({ format: 'uuid' }),
  /** Resource type for categorization (e.g., "config", "template", "widget") */
  type: Type.String({ minLength: 1, maxLength: 63 }),
  /** Human-readable name */
  name: Type.String({ minLength: 1, maxLength: 255 }),
  /** Optional description */
  description: Type.Union([Type.String(), Type.Null()]),
  /** Arbitrary JSON data associated with the resource */
  data: Type.Record(Type.String(), Type.Unknown()),
  /** Current status of the resource */
  status: Type.String({ default: 'active' }),
  /** Timestamp when the resource was created */
  createdAt: Type.String({ format: 'date-time' }),
  /** Timestamp when the resource was last updated */
  updatedAt: Type.String({ format: 'date-time' }),
});
export type Resource = Static<typeof ResourceSchema>;

// =============================================================================
// Resource Request Body Schemas
// =============================================================================

/**
 * Request body schema for creating a new resource.
 * Required fields: type, name
 * Optional fields: description, data, status
 */
export const CreateResourceBodySchema = Type.Object({
  /** Resource type for categorization */
  type: Type.String({ minLength: 1, maxLength: 63 }),
  /** Human-readable name */
  name: Type.String({ minLength: 1, maxLength: 255 }),
  /** Optional description */
  description: Type.Optional(Type.String()),
  /** Arbitrary JSON data (defaults to empty object) */
  data: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  /** Initial status (defaults to 'active') */
  status: Type.Optional(Type.String({ default: 'active' })),
});
export type CreateResourceBody = Static<typeof CreateResourceBodySchema>;

/**
 * Request body schema for updating an existing resource.
 * All fields are optional - only provided fields will be updated (PATCH semantics).
 */
export const UpdateResourceBodySchema = Type.Object({
  /** Update resource type */
  type: Type.Optional(Type.String({ minLength: 1, maxLength: 63 })),
  /** Update name */
  name: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  /** Update description (can be set to null to clear) */
  description: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  /** Update or merge data object */
  data: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  /** Update status */
  status: Type.Optional(Type.String()),
});
export type UpdateResourceBody = Static<typeof UpdateResourceBodySchema>;

// =============================================================================
// Resource Query Schemas
// =============================================================================

/**
 * Query parameters for listing resources.
 * Extends pagination with resource-specific filters.
 */
export const ListResourcesQuerySchema = Type.Intersect([
  PaginationQuerySchema,
  Type.Object({
    /** Filter by resource type */
    type: Type.Optional(Type.String()),
    /** Filter by status */
    status: Type.Optional(Type.String()),
    /** Search in name and description (case-insensitive) */
    search: Type.Optional(Type.String()),
  }),
]);
export type ListResourcesQuery = Static<typeof ListResourcesQuerySchema>;

// =============================================================================
// Resource Response Schemas
// =============================================================================

/**
 * Response schema for listing resources (paginated).
 */
export const ListResourcesResponseSchema = Type.Object({
  data: Type.Array(ResourceSchema),
  pagination: PaginationMetaSchema,
});
export type ListResourcesResponse = Static<typeof ListResourcesResponseSchema>;

/**
 * Response schema for getting a single resource.
 */
export const GetResourceResponseSchema = ResourceSchema;
export type GetResourceResponse = Static<typeof GetResourceResponseSchema>;

/**
 * Response schema for creating a resource.
 * Returns the complete created resource with server-generated fields.
 */
export const CreateResourceResponseSchema = Type.Object({
  resource: ResourceSchema,
});
export type CreateResourceResponse = Static<typeof CreateResourceResponseSchema>;

/**
 * Response schema for updating a resource.
 * Returns the complete updated resource.
 */
export const UpdateResourceResponseSchema = Type.Object({
  resource: ResourceSchema,
});
export type UpdateResourceResponse = Static<typeof UpdateResourceResponseSchema>;

/**
 * Response schema for deleting a resource.
 */
export const DeleteResourceResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
});
export type DeleteResourceResponse = Static<typeof DeleteResourceResponseSchema>;

// =============================================================================
// Bulk Operation Schemas
// =============================================================================

/**
 * Request body for bulk resource operations.
 */
export const BulkResourceIdsSchema = Type.Object({
  /** Array of resource IDs to operate on */
  ids: Type.Array(Type.String({ format: 'uuid' }), { minItems: 1, maxItems: 100 }),
});
export type BulkResourceIds = Static<typeof BulkResourceIdsSchema>;

/**
 * Response schema for bulk delete operation.
 */
export const BulkDeleteResponseSchema = Type.Object({
  success: Type.Boolean(),
  /** Number of resources deleted */
  deleted: Type.Number(),
  /** IDs that failed to delete (if any) */
  failed: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
});
export type BulkDeleteResponse = Static<typeof BulkDeleteResponseSchema>;
