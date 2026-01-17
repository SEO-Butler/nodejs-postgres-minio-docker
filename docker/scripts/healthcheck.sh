#!/bin/bash
# Docker HEALTHCHECK script
# Checks all three services: Node.js, PostgreSQL, MinIO

set -e

# Check Node.js application
if ! curl -sf http://localhost:3000/health > /dev/null 2>&1; then
    echo "Node.js health check failed"
    exit 1
fi

# Check PostgreSQL
if ! pg_isready -h /var/run/postgresql > /dev/null 2>&1; then
    echo "PostgreSQL health check failed"
    exit 1
fi

# Check MinIO
if ! curl -sf http://localhost:9000/minio/health/live > /dev/null 2>&1; then
    echo "MinIO health check failed"
    exit 1
fi

echo "All services healthy"
exit 0
