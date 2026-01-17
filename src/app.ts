import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import multipart from '@fastify/multipart';
import { config } from './config/index.js';
import { registerRoutes } from './routes/index.js';
import errorHandlerPlugin from './plugins/error-handler.plugin.js';
import databasePlugin from './plugins/database.plugin.js';
import storagePlugin from './plugins/storage.plugin.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      transport: config.nodeEnv === 'development'
        ? { target: 'pino-pretty', options: { colorize: true } }
        : undefined,
    },
    genReqId: () => crypto.randomUUID(),
  });

  // Register core plugins
  await app.register(cors, { origin: config.corsOrigin });
  await app.register(helmet);
  await app.register(sensible);
  await app.register(errorHandlerPlugin);

  // Register multipart for file uploads
  await app.register(multipart, {
    limits: {
      fileSize: config.maxFileSize,
    },
  });

  // Register database and storage plugins
  await app.register(databasePlugin);
  await app.register(storagePlugin);

  // Register routes
  await registerRoutes(app);

  return app;
}
