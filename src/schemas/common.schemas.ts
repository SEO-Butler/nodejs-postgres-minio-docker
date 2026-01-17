/**
 * Common/shared TypeBox schemas used across the application.
 * These provide reusable validation patterns for pagination, errors, and common parameters.
 */

import { Type, Static } from '@sinclair/typebox';

// =============================================================================
// Primitive Type Schemas
// =============================================================================

/**
 * UUID format validation schema.
 * Used for all entity identifiers throughout the application.
 */
export const UuidSchema = Type.String({ format: 'uuid' });
export type Uuid = Static<typeof UuidSchema>;

// =============================================================================
// Pagination Schemas
// =============================================================================

/**
 * Query parameters for paginated list endpoints.
 * Supports page-based pagination with sorting options.
 *
 * @example
 * // GET /api/resources?page=2&limit=50&sort=createdAt&order=desc
 */
export const PaginationQuerySchema = Type.Object({
  /** Current page number (1-indexed) */
  page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
  /** Number of items per page */
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
  /** Field to sort by */
  sort: Type.Optional(Type.String()),
  /** Sort direction */
  order: Type.Optional(
    Type.Union([Type.Literal('asc'), Type.Literal('desc')], { default: 'desc' })
  ),
});
export type PaginationQuery = Static<typeof PaginationQuerySchema>;

/**
 * Pagination metadata included in paginated responses.
 * Provides information for building pagination UI controls.
 */
export const PaginationMetaSchema = Type.Object({
  /** Current page number */
  page: Type.Number(),
  /** Items per page */
  limit: Type.Number(),
  /** Total number of items across all pages */
  total: Type.Number(),
  /** Total number of pages */
  totalPages: Type.Number(),
  /** Whether there is a next page */
  hasNext: Type.Boolean(),
  /** Whether there is a previous page */
  hasPrev: Type.Boolean(),
});
export type PaginationMeta = Static<typeof PaginationMetaSchema>;

// =============================================================================
// Error Response Schemas
// =============================================================================

/**
 * Standard error response format.
 * All API errors should conform to this structure for consistent client handling.
 *
 * @example
 * {
 *   "error": {
 *     "code": "RESOURCE_NOT_FOUND",
 *     "message": "The requested resource does not exist",
 *     "details": { "id": "123e4567-e89b-12d3-a456-426614174000" }
 *   }
 * }
 */
export const ErrorResponseSchema = Type.Object({
  error: Type.Object({
    /** Machine-readable error code (e.g., "VALIDATION_ERROR", "NOT_FOUND") */
    code: Type.String(),
    /** Human-readable error message */
    message: Type.String(),
    /** Optional additional error details (validation errors, context, etc.) */
    details: Type.Optional(Type.Unknown()),
  }),
});
export type ErrorResponse = Static<typeof ErrorResponseSchema>;

// =============================================================================
// Common Parameter Schemas
// =============================================================================

/**
 * Path parameter schema for endpoints requiring a single ID.
 * Used for GET /resource/:id, PUT /resource/:id, DELETE /resource/:id patterns.
 */
export const IdParamSchema = Type.Object({
  id: UuidSchema,
});
export type IdParam = Static<typeof IdParamSchema>;

// =============================================================================
// Common Response Schemas
// =============================================================================

/**
 * Generic success response for operations that don't return data.
 */
export const SuccessResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
});
export type SuccessResponse = Static<typeof SuccessResponseSchema>;

/**
 * Helper function to create a paginated response schema for any data type.
 * Use this to wrap your entity schemas in list endpoints.
 *
 * @example
 * const ListUsersResponseSchema = createPaginatedResponseSchema(UserSchema);
 */
export const createPaginatedResponseSchema = <T extends ReturnType<typeof Type.Object>>(
  dataSchema: T
) =>
  Type.Object({
    data: Type.Array(dataSchema),
    pagination: PaginationMetaSchema,
  });
