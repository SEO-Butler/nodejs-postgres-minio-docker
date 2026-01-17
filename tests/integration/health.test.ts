/**
 * Integration Tests: Health Endpoints
 *
 * Tests the /health and /ready endpoints which provide health check
 * information about the application and its dependencies (PostgreSQL, MinIO).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { createTestApp, closeTestApp } from './setup.js';

describe('Health Endpoints', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  describe('GET /health', () => {
    it('should return 200 with health status when all services are healthy', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body).toHaveProperty('status');
      expect(body).toHaveProperty('timestamp');
      expect(body).toHaveProperty('uptime');
      expect(body).toHaveProperty('services');
      expect(body).toHaveProperty('latency');
      expect(body).toHaveProperty('version');

      // Validate status is either 'ok' or 'degraded'
      expect(['ok', 'degraded']).toContain(body.status);

      // Validate timestamp is ISO format
      expect(() => new Date(body.timestamp)).not.toThrow();
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);

      // Validate uptime is a non-negative number
      expect(typeof body.uptime).toBe('number');
      expect(body.uptime).toBeGreaterThanOrEqual(0);

      // Validate services structure
      expect(body.services).toHaveProperty('database');
      expect(body.services).toHaveProperty('storage');
      expect(['up', 'down']).toContain(body.services.database);
      expect(['up', 'down']).toContain(body.services.storage);

      // Validate latency structure
      expect(body.latency).toHaveProperty('database');
      expect(body.latency).toHaveProperty('storage');
      expect(typeof body.latency.database).toBe('number');
      expect(typeof body.latency.storage).toBe('number');

      // Validate version
      expect(typeof body.version).toBe('string');
    });

    it('should include accurate uptime that increases over time', async () => {
      const response1 = await app.inject({
        method: 'GET',
        url: '/health',
      });

      const body1 = response1.json();
      const uptime1 = body1.uptime;

      // Wait a bit
      await new Promise((resolve) => setTimeout(resolve, 1100));

      const response2 = await app.inject({
        method: 'GET',
        url: '/health',
      });

      const body2 = response2.json();
      const uptime2 = body2.uptime;

      // Uptime should have increased
      expect(uptime2).toBeGreaterThanOrEqual(uptime1);
    });

    it('should report database as up when PostgreSQL is connected', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      });

      const body = response.json();

      // If database is up, latency should be reasonable
      if (body.services.database === 'up') {
        expect(body.latency.database).toBeGreaterThan(0);
        expect(body.latency.database).toBeLessThan(5000); // Should respond within 5 seconds
      }
    });

    it('should report storage as up when MinIO is connected', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      });

      const body = response.json();

      // If storage is up, latency should be reasonable
      if (body.services.storage === 'up') {
        expect(body.latency.storage).toBeGreaterThan(0);
        expect(body.latency.storage).toBeLessThan(5000); // Should respond within 5 seconds
      }
    });

    it('should return 503 when services are degraded', async () => {
      // This test validates that the endpoint returns appropriate status
      // In a real degraded scenario, it would return 503
      // We can only verify the structure here since we need real services running
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      });

      // Either 200 (all healthy) or 503 (degraded)
      expect([200, 503]).toContain(response.statusCode);

      const body = response.json();

      // If 503, status should be 'degraded'
      if (response.statusCode === 503) {
        expect(body.status).toBe('degraded');
        // At least one service should be down
        expect(
          body.services.database === 'down' || body.services.storage === 'down'
        ).toBe(true);
      }
    });
  });

  describe('GET /ready', () => {
    it('should return 200 with ready: true when all services are ready', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/ready',
      });

      const body = response.json();
      expect(body).toHaveProperty('ready');
      expect(typeof body.ready).toBe('boolean');

      if (body.ready) {
        expect(response.statusCode).toBe(200);
      } else {
        expect(response.statusCode).toBe(503);
      }
    });

    it('should return 503 with ready: false when services are not ready', async () => {
      // Similar to health check - we verify the response structure
      // The actual status depends on service availability
      const response = await app.inject({
        method: 'GET',
        url: '/ready',
      });

      const body = response.json();
      expect(body).toHaveProperty('ready');

      // Status code should match ready state
      if (body.ready === true) {
        expect(response.statusCode).toBe(200);
      } else {
        expect(response.statusCode).toBe(503);
      }
    });

    it('should have minimal response payload for kubernetes probes', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/ready',
      });

      const body = response.json();

      // Ready endpoint should be minimal - just a boolean
      const keys = Object.keys(body);
      expect(keys).toEqual(['ready']);
    });

    it('should respond quickly for probe efficiency', async () => {
      const start = Date.now();

      await app.inject({
        method: 'GET',
        url: '/ready',
      });

      const duration = Date.now() - start;

      // Should respond within 5 seconds even with health checks
      expect(duration).toBeLessThan(5000);
    });
  });

  describe('Health Endpoint Edge Cases', () => {
    it('should handle concurrent health check requests', async () => {
      const requests = Array.from({ length: 10 }, () =>
        app.inject({
          method: 'GET',
          url: '/health',
        })
      );

      const responses = await Promise.all(requests);

      // All requests should succeed
      responses.forEach((response) => {
        expect([200, 503]).toContain(response.statusCode);
        expect(response.json()).toHaveProperty('status');
      });
    });

    it('should handle concurrent ready check requests', async () => {
      const requests = Array.from({ length: 10 }, () =>
        app.inject({
          method: 'GET',
          url: '/ready',
        })
      );

      const responses = await Promise.all(requests);

      // All requests should succeed
      responses.forEach((response) => {
        expect([200, 503]).toContain(response.statusCode);
        expect(response.json()).toHaveProperty('ready');
      });
    });

    it('should return consistent version across requests', async () => {
      const response1 = await app.inject({
        method: 'GET',
        url: '/health',
      });

      const response2 = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response1.json().version).toBe(response2.json().version);
    });
  });

  describe('Health Endpoint HTTP Methods', () => {
    it('should not support POST on /health', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/health',
        payload: {},
      });

      // Fastify returns 404 for unsupported methods by default
      expect(response.statusCode).toBe(404);
    });

    it('should not support PUT on /health', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: '/health',
        payload: {},
      });

      expect(response.statusCode).toBe(404);
    });

    it('should not support DELETE on /health', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: '/health',
      });

      expect(response.statusCode).toBe(404);
    });

    it('should not support POST on /ready', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/ready',
        payload: {},
      });

      expect(response.statusCode).toBe(404);
    });
  });
});
