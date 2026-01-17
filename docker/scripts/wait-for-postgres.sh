#!/bin/bash
# Wait for PostgreSQL to be ready
# Usage: wait-for-postgres.sh [timeout_seconds]

TIMEOUT=${1:-30}
COUNTER=0

echo "Waiting for PostgreSQL to be ready..."

until pg_isready -h /var/run/postgresql > /dev/null 2>&1; do
    COUNTER=$((COUNTER + 1))
    if [ $COUNTER -ge $TIMEOUT ]; then
        echo "Timeout waiting for PostgreSQL"
        exit 1
    fi
    sleep 1
done

echo "PostgreSQL is ready"
exit 0
