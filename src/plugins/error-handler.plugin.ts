import { FastifyInstance, FastifyError } from 'fastify';
import fp from 'fastify-plugin';
import { AppError } from '../utils/errors.js';

async function errorHandlerPlugin(app: FastifyInstance): Promise<void> {
  app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
    const { log } = request;

    if (error instanceof AppError) {
      log.warn({ err: error, code: error.code }, error.message);
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      });
    }

    if ('validation' in error && error.validation) {
      log.warn({ err: error }, 'Validation error');
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: error.validation,
        },
      });
    }

    log.error({ err: error }, 'Unexpected error');

    const message = process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : error.message;

    return reply.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message,
      },
    });
  });
}

export default fp(errorHandlerPlugin, {
  name: 'error-handler',
});
