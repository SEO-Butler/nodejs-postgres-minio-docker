import { FastifyInstance, FastifyPluginAsync } from 'fastify';

const healthRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  const startTime = Date.now();

  app.get('/health', async (_request, reply) => {
    const uptime = Math.floor((Date.now() - startTime) / 1000);

    // Check actual service health
    const [dbHealth, storageHealth] = await Promise.all([
      app.checkDatabaseHealth().catch(() => ({ healthy: false, latencyMs: 0 })),
      app.checkStorageHealth().catch(() => ({ healthy: false, latencyMs: 0 })),
    ]);

    const allHealthy = dbHealth.healthy && storageHealth.healthy;

    return reply.code(allHealthy ? 200 : 503).send({
      status: allHealthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime,
      services: {
        database: dbHealth.healthy ? 'up' : 'down',
        storage: storageHealth.healthy ? 'up' : 'down',
      },
      latency: {
        database: dbHealth.latencyMs,
        storage: storageHealth.latencyMs,
      },
      version: process.env.npm_package_version || '1.0.0',
    });
  });

  app.get('/ready', async (_request, reply) => {
    // Check if all dependencies are ready
    const [dbHealth, storageHealth] = await Promise.all([
      app.checkDatabaseHealth().catch(() => ({ healthy: false })),
      app.checkStorageHealth().catch(() => ({ healthy: false })),
    ]);

    const ready = dbHealth.healthy && storageHealth.healthy;

    return reply.code(ready ? 200 : 503).send({
      ready,
    });
  });
};

export default healthRoutes;
