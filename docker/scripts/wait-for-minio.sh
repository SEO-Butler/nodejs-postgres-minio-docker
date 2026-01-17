#!/bin/bash
# Wait for MinIO to be ready
# Usage: wait-for-minio.sh [timeout_seconds]

TIMEOUT=${1:-30}
COUNTER=0

echo "Waiting for MinIO to be ready..."

until curl -sf http://localhost:9000/minio/health/live > /dev/null 2>&1; do
    COUNTER=$((COUNTER + 1))
    if [ $COUNTER -ge $TIMEOUT ]; then
        echo "Timeout waiting for MinIO"
        exit 1
    fi
    sleep 1
done

echo "MinIO is ready"
exit 0
