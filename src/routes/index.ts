import { FastifyInstance } from 'fastify';
import healthRoutes from './health.routes.js';
import filesRoutes from './files.routes.js';
import resourcesRoutes from './resources.routes.js';

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  // Health check routes (no prefix)
  await app.register(healthRoutes);

  // API routes with prefixes
  await app.register(filesRoutes, { prefix: '/api/files' });
  await app.register(resourcesRoutes, { prefix: '/api/resources' });
}
