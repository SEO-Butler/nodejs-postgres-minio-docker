/**
 * File API Routes
 *
 * Handles file upload, download, metadata retrieval, and deletion.
 * Files are stored in MinIO object storage with metadata in PostgreSQL.
 *
 * All routes are prefixed with /api/files when registered.
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { fileService } from '../services/index.js';
import {
  IdParamSchema,
  ListFilesQuerySchema,
  UploadFileQuerySchema,
  ListFilesResponseSchema,
  UploadFileResponseSchema,
  GetFileMetaResponseSchema,
  DeleteFileResponseSchema,
  PresignedUrlQuerySchema,
  PresignedUrlResponseSchema,
  type IdParam,
  type ListFilesQuery,
  type UploadFileQuery,
  type PresignedUrlQuery,
} from '../schemas/index.js';

const filesRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  /**
   * GET / - List files with pagination and filtering
   *
   * Query params:
   * - page: Page number (default: 1)
   * - limit: Items per page (default: 20, max: 100)
   * - sort: Field to sort by
   * - order: Sort direction ('asc' | 'desc')
   * - bucket: Filter by bucket name
   * - mimeType: Filter by MIME type (prefix matching supported)
   * - uploadedBy: Filter by uploader ID
   */
  fastify.get<{
    Querystring: ListFilesQuery;
  }>('/', {
    schema: {
      querystring: ListFilesQuerySchema,
      response: {
        200: ListFilesResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { page = 1, limit = 20, sort, order, bucket, mimeType, uploadedBy } = request.query;

    const result = await fileService.listFiles({
      db: fastify.db,
      page,
      limit,
      sort,
      order,
      bucket,
      mimeType,
      uploadedBy,
    });

    return reply.send(result);
  });

  /**
   * POST / - Upload a file
   *
   * Accepts multipart/form-data with a single file field.
   *
   * Query params:
   * - bucket: Target bucket (default: 'uploads')
   * - uploadedBy: User ID to associate with the upload
   *
   * The file is stored in MinIO and metadata is saved to PostgreSQL.
   */
  fastify.post<{
    Querystring: UploadFileQuery;
  }>('/', {
    schema: {
      querystring: UploadFileQuerySchema,
      response: {
        201: UploadFileResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { bucket, uploadedBy } = request.query;

    // Get the uploaded file from the multipart request
    const uploadedFile = await request.file();

    if (!uploadedFile) {
      // Throw a validation error that will be caught by the error handler
      const error = new Error('No file provided in the request');
      (error as Error & { statusCode: number }).statusCode = 400;
      throw error;
    }

    const file = await fileService.uploadFile({
      db: fastify.db,
      storage: fastify.storage,
      file: {
        filename: uploadedFile.filename,
        mimetype: uploadedFile.mimetype,
        file: uploadedFile.file,
      },
      bucket,
      uploadedBy,
    });

    return reply.code(201).send({ file });
  });

  /**
   * GET /:id - Download a file
   *
   * Streams the file content directly from MinIO.
   * Sets appropriate Content-Type and Content-Disposition headers
   * for browser download handling.
   */
  fastify.get<{
    Params: IdParam;
  }>('/:id', {
    schema: {
      params: IdParamSchema,
      // No response schema for binary streams
    },
  }, async (request, reply) => {
    const { id } = request.params;

    const { stream, file } = await fileService.downloadFile({
      db: fastify.db,
      storage: fastify.storage,
      id,
    });

    // Set headers for file download
    // Content-Disposition: attachment triggers download in browsers
    // Use encodeURIComponent to handle special characters in filename
    const encodedFilename = encodeURIComponent(file.originalName);

    return reply
      .type(file.mimeType)
      .header('Content-Disposition', `attachment; filename="${encodedFilename}"`)
      .header('Content-Length', file.sizeBytes)
      .send(stream);
  });

  /**
   * GET /:id/meta - Get file metadata
   *
   * Returns file metadata without downloading the actual file content.
   * Useful for displaying file info in UI or validating before download.
   */
  fastify.get<{
    Params: IdParam;
  }>('/:id/meta', {
    schema: {
      params: IdParamSchema,
      response: {
        200: GetFileMetaResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params;

    const file = await fileService.getFileMeta(fastify.db, id);

    return reply.send(file);
  });

  /**
   * DELETE /:id - Delete a file
   *
   * Removes the file from both MinIO storage and the database.
   * This operation cannot be undone.
   */
  fastify.delete<{
    Params: IdParam;
  }>('/:id', {
    schema: {
      params: IdParamSchema,
      response: {
        200: DeleteFileResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params;

    await fileService.deleteFile({
      db: fastify.db,
      storage: fastify.storage,
      id,
    });

    return reply.send({
      success: true,
      message: 'File deleted successfully',
    });
  });

  /**
   * GET /:id/presigned - Generate a presigned URL for direct download
   *
   * Returns a time-limited URL that allows direct access to the file
   * from MinIO, bypassing the API server for the actual download.
   *
   * Query params:
   * - expiresIn: URL expiration time in seconds (default: 3600, max: 604800)
   *
   * Use cases:
   * - Offloading downloads from the API server
   * - Providing temporary public access to private files
   * - Browser-direct downloads for large files
   */
  fastify.get<{
    Params: IdParam;
    Querystring: PresignedUrlQuery;
  }>('/:id/presigned', {
    schema: {
      params: IdParamSchema,
      querystring: PresignedUrlQuerySchema,
      response: {
        200: PresignedUrlResponseSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params;
    const { expiresIn = 3600 } = request.query;

    const url = await fileService.getPresignedUrl({
      db: fastify.db,
      storage: fastify.storage,
      id,
      expiresIn,
    });

    // Calculate expiration timestamp
    const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

    return reply.send({
      url,
      expiresAt,
    });
  });
};

export default filesRoutes;
