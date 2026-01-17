# Technical Architecture Decisions
## Node.js + PostgreSQL + MinIO Single-Container Application

**Document Version:** 1.0
**Created:** 2026-01-16
**Author:** Senior Full-Stack Architect
**Status:** APPROVED

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Technology Stack Decisions](#2-technology-stack-decisions)
3. [Project Folder Structure](#3-project-folder-structure)
4. [Dockerfile Strategy](#4-dockerfile-strategy)
5. [s6-overlay Service Configuration](#5-s6-overlay-service-configuration)
6. [Database Schema Design](#6-database-schema-design)
7. [MinIO Organization Strategy](#7-minio-organization-strategy)
8. [API Route Structure](#8-api-route-structure)
9. [Environment Variable Handling](#9-environment-variable-handling)
10. [Error Handling Patterns](#10-error-handling-patterns)
11. [Logging Strategy](#11-logging-strategy)
12. [File Naming Conventions](#12-file-naming-conventions)
13. [Security Considerations](#13-security-considerations)
14. [Performance Guidelines](#14-performance-guidelines)

---

## 1. Executive Summary

This document defines the technical architecture for a self-contained Docker application running Node.js, PostgreSQL, and MinIO under s6-overlay process supervision. The architecture prioritizes simplicity, maintainability, and operational clarity for small-scale deployments.

### Key Architectural Principles

1. **Explicit over implicit** - Configuration is visible and documented
2. **Fail fast, fail loud** - Services validate dependencies at startup
3. **Stateless application, stateful storage** - App code is disposable; data is not
4. **Defense in depth** - Multiple layers of input validation and error handling

---

## 2. Technology Stack Decisions

### 2.1 Web Framework: Fastify

**Decision:** Use Fastify over Express

**Rationale:**
- 2-3x faster than Express in benchmarks (matters for health checks under load)
- Built-in JSON schema validation reduces boilerplate
- First-class TypeScript support
- Better async/await handling with proper error propagation
- Structured logging via pino is included by default
- Plugin architecture prevents middleware ordering issues

**Package:** `fastify@5.2.1`

**Trade-offs Accepted:**
- Smaller ecosystem than Express (mitigated by Express compatibility layer if needed)
- Team may need to learn Fastify patterns

### 2.2 Database Client: pg (node-postgres) with Kysely

**Decision:** Use `pg` with Kysely query builder instead of Prisma

**Rationale:**
- No code generation step simplifies Docker builds
- Full SQL control for optimization
- Kysely provides type-safe queries without ORM overhead
- Connection pooling via `pg.Pool` is battle-tested
- Smaller dependency footprint (~2MB vs Prisma's ~15MB+)
- Migration support via `kysely` built-in migrator

**Packages:**
- `pg@8.13.1` - PostgreSQL client
- `kysely@0.27.4` - Type-safe SQL query builder
- `@types/pg@8.11.10` - TypeScript definitions

**Why not Prisma:**
- Prisma Client generation adds build complexity
- Binary engine increases image size by ~50MB
- Overkill for a single-database, single-schema application
- Connection pool management is less transparent

### 2.3 MinIO Client: Official AWS SDK v3

**Decision:** Use AWS SDK v3 instead of MinIO's client

**Rationale:**
- MinIO is S3-compatible; using AWS SDK ensures portability
- AWS SDK v3 is modular (import only what you need)
- Better TypeScript support and documentation
- Easier migration path if storage backend changes
- Tree-shakeable for smaller bundle size

**Packages:**
- `@aws-sdk/client-s3@3.712.0` - S3 operations
- `@aws-sdk/s3-request-presigner@3.712.0` - Presigned URLs
- `@aws-sdk/lib-storage@3.712.0` - Multipart uploads

### 2.4 Runtime & Build

**Decision:** Node.js 20 LTS with TypeScript, compiled to JavaScript for production

**Rationale:**
- Node 20 LTS is stable through April 2026
- TypeScript catches errors at compile time
- Production runs compiled JS (no ts-node overhead)
- ESM modules for modern import/export

**Packages:**
- `typescript@5.7.2` - Compiler
- `tsx@4.19.2` - Development execution (fast, ESM-native)
- `@types/node@20.17.10` - Node.js type definitions

### 2.5 Validation & Serialization

**Decision:** Use Fastify's built-in JSON Schema validation with TypeBox

**Rationale:**
- TypeBox generates JSON Schema from TypeScript types
- Single source of truth for validation and types
- Fastify uses AJV internally (fastest JSON validator)
- Request/response schemas also generate OpenAPI documentation

**Package:** `@sinclair/typebox@0.34.14`

### 2.6 File Upload Handling

**Decision:** Use @fastify/multipart with stream processing

**Rationale:**
- Streams files directly to MinIO without disk buffering
- Memory-efficient for large files
- Built-in file size limits
- Integrates cleanly with Fastify lifecycle

**Package:** `@fastify/multipart@9.0.3`

### 2.7 Process Supervision: s6-overlay v3

**Decision:** Use s6-overlay v3.2.0.2 for process management

**Rationale:**
- Designed specifically for containers (unlike systemd)
- Proper signal handling and process reaping
- Dependency ordering via `dependencies.d`
- Clean finish scripts for graceful shutdown
- Minimal footprint (~3MB)
- Active maintenance and documentation

### 2.8 Base Image: Debian Bookworm Slim

**Decision:** Use `debian:bookworm-slim` as base

**Rationale:**
- Smaller than Ubuntu (~75MB vs ~78MB base)
- More stable package versions than Alpine
- No glibc compatibility issues (Alpine uses musl)
- PostgreSQL 16 available in official repos
- Better debugging tools available if needed

### 2.9 Complete Package List

```json
{
  "dependencies": {
    "fastify": "5.2.1",
    "@fastify/multipart": "9.0.3",
    "@fastify/cors": "10.0.2",
    "@fastify/helmet": "13.0.1",
    "@fastify/sensible": "6.0.3",
    "@fastify/swagger": "9.4.2",
    "@fastify/swagger-ui": "5.2.2",
    "pg": "8.13.1",
    "kysely": "0.27.4",
    "@aws-sdk/client-s3": "3.712.0",
    "@aws-sdk/s3-request-presigner": "3.712.0",
    "@aws-sdk/lib-storage": "3.712.0",
    "@sinclair/typebox": "0.34.14",
    "pino": "9.6.0",
    "pino-pretty": "13.0.0",
    "dotenv": "16.4.7",
    "uuid": "11.0.5"
  },
  "devDependencies": {
    "typescript": "5.7.2",
    "tsx": "4.19.2",
    "@types/node": "20.17.10",
    "@types/pg": "8.11.10",
    "@types/uuid": "10.0.0",
    "vitest": "2.1.8",
    "@vitest/coverage-v8": "2.1.8",
    "supertest": "7.0.0",
    "@types/supertest": "6.0.2"
  }
}
```

---

## 3. Project Folder Structure

```
/home/derick/2026Vibe/PROJECTS/260116Docker/
├── .dockerignore
├── .env.example
├── .gitignore
├── docker-compose.yml              # Production compose
├── docker-compose.dev.yml          # Development overrides
├── Dockerfile
├── package.json
├── package-lock.json
├── tsconfig.json
├── vitest.config.ts
├── PRD.md
│
├── spec/                           # Specifications & planning
│   ├── architecture-decisions.md   # This document
│   ├── DEV_Progress.md
│   ├── phase1-planning.md
│   ├── phase2-docker.md
│   ├── phase3-nodejs.md
│   ├── phase4-integration.md
│   └── phase5-deployment.md
│
├── docker/                         # Docker build assets
│   ├── s6-rc.d/                    # s6-overlay service definitions
│   │   ├── init-data/              # One-shot: create directories
│   │   │   ├── type                # "oneshot"
│   │   │   ├── up                  # Script to run
│   │   │   └── dependencies.d/     # Empty (runs first)
│   │   │
│   │   ├── postgres/               # PostgreSQL longrun service
│   │   │   ├── type                # "longrun"
│   │   │   ├── run                 # Start script
│   │   │   ├── finish              # Cleanup script
│   │   │   ├── notification-fd     # "3" for readiness
│   │   │   └── dependencies.d/
│   │   │       └── init-data       # Depends on init-data
│   │   │
│   │   ├── postgres-init/          # One-shot: init database
│   │   │   ├── type                # "oneshot"
│   │   │   ├── up                  # Init script
│   │   │   └── dependencies.d/
│   │   │       └── postgres        # Depends on postgres running
│   │   │
│   │   ├── minio/                  # MinIO longrun service
│   │   │   ├── type                # "longrun"
│   │   │   ├── run                 # Start script
│   │   │   ├── finish              # Cleanup script
│   │   │   ├── notification-fd     # "3" for readiness
│   │   │   └── dependencies.d/
│   │   │       └── init-data       # Depends on init-data
│   │   │
│   │   ├── minio-init/             # One-shot: create buckets
│   │   │   ├── type                # "oneshot"
│   │   │   ├── up                  # Bucket creation script
│   │   │   └── dependencies.d/
│   │   │       └── minio           # Depends on minio running
│   │   │
│   │   ├── nodejs/                 # Node.js longrun service
│   │   │   ├── type                # "longrun"
│   │   │   ├── run                 # Start script
│   │   │   ├── finish              # Cleanup script
│   │   │   └── dependencies.d/
│   │   │       ├── postgres-init   # Depends on DB ready
│   │   │       └── minio-init      # Depends on MinIO ready
│   │   │
│   │   └── user/                   # Bundle definition
│   │       └── contents.d/
│   │           ├── init-data
│   │           ├── postgres
│   │           ├── postgres-init
│   │           ├── minio
│   │           ├── minio-init
│   │           └── nodejs
│   │
│   ├── scripts/                    # Build and runtime scripts
│   │   ├── healthcheck.sh          # Docker HEALTHCHECK script
│   │   ├── wait-for-postgres.sh    # Postgres readiness check
│   │   └── wait-for-minio.sh       # MinIO readiness check
│   │
│   └── config/                     # Service configurations
│       ├── postgresql.conf         # PostgreSQL configuration
│       └── pg_hba.conf             # PostgreSQL auth config
│
├── src/                            # Application source code
│   ├── index.ts                    # Application entry point
│   ├── app.ts                      # Fastify app factory
│   │
│   ├── config/                     # Configuration management
│   │   ├── index.ts                # Config aggregator
│   │   ├── env.ts                  # Environment validation
│   │   ├── database.ts             # Database config
│   │   └── storage.ts              # MinIO config
│   │
│   ├── db/                         # Database layer
│   │   ├── index.ts                # Database client export
│   │   ├── connection.ts           # Pool management
│   │   ├── types.ts                # Database types (Kysely)
│   │   └── migrations/             # SQL migrations
│   │       ├── 001_initial_schema.ts
│   │       └── migrator.ts         # Migration runner
│   │
│   ├── storage/                    # MinIO/S3 layer
│   │   ├── index.ts                # Storage client export
│   │   ├── client.ts               # S3 client configuration
│   │   └── operations.ts           # Upload/download helpers
│   │
│   ├── routes/                     # API route handlers
│   │   ├── index.ts                # Route registration
│   │   ├── health.routes.ts        # /health, /ready
│   │   ├── files.routes.ts         # /api/files/*
│   │   └── resources.routes.ts     # /api/resources/*
│   │
│   ├── schemas/                    # TypeBox schemas
│   │   ├── common.schemas.ts       # Shared schemas
│   │   ├── file.schemas.ts         # File operation schemas
│   │   └── resource.schemas.ts     # Resource schemas
│   │
│   ├── services/                   # Business logic
│   │   ├── file.service.ts         # File operations
│   │   └── resource.service.ts     # Resource CRUD
│   │
│   ├── plugins/                    # Fastify plugins
│   │   ├── database.plugin.ts      # DB connection decorator
│   │   ├── storage.plugin.ts       # S3 client decorator
│   │   └── error-handler.plugin.ts # Global error handling
│   │
│   ├── utils/                      # Utility functions
│   │   ├── logger.ts               # Pino logger setup
│   │   ├── errors.ts               # Custom error classes
│   │   └── stream.ts               # Stream utilities
│   │
│   └── types/                      # TypeScript type definitions
│       ├── fastify.d.ts            # Fastify augmentations
│       └── env.d.ts                # Environment types
│
├── tests/                          # Test files
│   ├── setup.ts                    # Test configuration
│   ├── helpers/                    # Test utilities
│   │   ├── app.ts                  # Test app factory
│   │   └── fixtures.ts             # Test data
│   ├── unit/                       # Unit tests
│   │   ├── services/
│   │   └── utils/
│   └── integration/                # Integration tests
│       ├── health.test.ts
│       ├── files.test.ts
│       └── resources.test.ts
│
└── dist/                           # Compiled JavaScript (gitignored)
    └── ...
```

---

## 4. Dockerfile Strategy

### 4.1 Multi-Stage Build Overview

```
┌─────────────────────────────────────────────────────────────┐
│  Stage 1: base                                               │
│  - Debian bookworm-slim                                      │
│  - Install s6-overlay                                        │
│  - Create app user and directories                           │
├─────────────────────────────────────────────────────────────┤
│  Stage 2: postgres-builder                                   │
│  - Install PostgreSQL 16 packages                            │
│  - Configure PostgreSQL                                      │
├─────────────────────────────────────────────────────────────┤
│  Stage 3: minio-builder                                      │
│  - Download MinIO binary                                     │
│  - Download mc (MinIO Client)                                │
├─────────────────────────────────────────────────────────────┤
│  Stage 4: node-builder                                       │
│  - Node.js 20 LTS                                           │
│  - npm ci (production + dev for build)                       │
│  - TypeScript compilation                                    │
├─────────────────────────────────────────────────────────────┤
│  Stage 5: production-deps                                    │
│  - Node.js 20 LTS                                           │
│  - npm ci --omit=dev                                        │
├─────────────────────────────────────────────────────────────┤
│  Stage 6: final                                              │
│  - FROM base                                                 │
│  - COPY PostgreSQL from postgres-builder                     │
│  - COPY MinIO from minio-builder                             │
│  - COPY node_modules from production-deps                    │
│  - COPY compiled JS from node-builder                        │
│  - COPY s6-overlay service definitions                       │
│  - Set up volumes and expose ports                           │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 Dockerfile Specification

```dockerfile
# syntax=docker/dockerfile:1.7

# ==============================================================================
# Stage 1: Base image with s6-overlay
# ==============================================================================
FROM debian:bookworm-slim AS base

ARG S6_OVERLAY_VERSION=3.2.0.2
ARG TARGETARCH

# Install base dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    xz-utils \
    && rm -rf /var/lib/apt/lists/*

# Install s6-overlay
ADD https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-noarch.tar.xz /tmp/
ADD https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-${TARGETARCH}.tar.xz /tmp/
RUN tar -C / -Jxpf /tmp/s6-overlay-noarch.tar.xz \
    && tar -C / -Jxpf /tmp/s6-overlay-${TARGETARCH}.tar.xz \
    && rm /tmp/s6-overlay-*.tar.xz

# Create app user (UID 1000 for compatibility)
RUN groupadd -g 1000 appgroup \
    && useradd -u 1000 -g appgroup -m -s /bin/bash appuser

# Create data directories
RUN mkdir -p /data/pg /data/minio /app \
    && chown -R appuser:appgroup /data /app

# ==============================================================================
# Stage 2: PostgreSQL installation
# ==============================================================================
FROM base AS postgres-builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    postgresql-16 \
    postgresql-client-16 \
    && rm -rf /var/lib/apt/lists/*

# ==============================================================================
# Stage 3: MinIO binary
# ==============================================================================
FROM base AS minio-builder

ARG TARGETARCH
ARG MINIO_VERSION=RELEASE.2024-12-18T13-15-44Z

RUN curl -fsSL https://dl.min.io/server/minio/release/linux-${TARGETARCH}/archive/minio.${MINIO_VERSION} \
    -o /usr/local/bin/minio \
    && chmod +x /usr/local/bin/minio

RUN curl -fsSL https://dl.min.io/client/mc/release/linux-${TARGETARCH}/mc \
    -o /usr/local/bin/mc \
    && chmod +x /usr/local/bin/mc

# ==============================================================================
# Stage 4: Node.js build
# ==============================================================================
FROM node:20.18-bookworm-slim AS node-builder

WORKDIR /build

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src/ ./src/

RUN npm run build

# ==============================================================================
# Stage 5: Production dependencies only
# ==============================================================================
FROM node:20.18-bookworm-slim AS production-deps

WORKDIR /build

COPY package*.json ./
RUN npm ci --omit=dev

# ==============================================================================
# Stage 6: Final image
# ==============================================================================
FROM base AS final

# Copy PostgreSQL from builder
COPY --from=postgres-builder /usr/lib/postgresql /usr/lib/postgresql
COPY --from=postgres-builder /usr/share/postgresql /usr/share/postgresql
RUN ln -s /usr/lib/postgresql/16/bin/* /usr/local/bin/

# Copy MinIO from builder
COPY --from=minio-builder /usr/local/bin/minio /usr/local/bin/minio
COPY --from=minio-builder /usr/local/bin/mc /usr/local/bin/mc

# Install Node.js runtime only (no npm needed in production)
COPY --from=node-builder /usr/local/bin/node /usr/local/bin/node

# Copy application
WORKDIR /app
COPY --from=production-deps /build/node_modules ./node_modules
COPY --from=node-builder /build/dist ./dist
COPY package.json ./

# Copy s6-overlay service definitions
COPY docker/s6-rc.d/ /etc/s6-overlay/s6-rc.d/
COPY docker/scripts/ /usr/local/bin/
COPY docker/config/ /etc/

# Make scripts executable
RUN chmod +x /usr/local/bin/*.sh

# Set permissions
RUN chown -R appuser:appgroup /app

# Environment defaults
ENV NODE_ENV=production
ENV S6_KEEP_ENV=1
ENV S6_BEHAVIOUR_IF_STAGE2_FAILS=2
ENV S6_CMD_WAIT_FOR_SERVICES_MAXTIME=60000

# Volumes
VOLUME ["/data"]

# Expose ports
EXPOSE 3000 9001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=45s --retries=3 \
    CMD /usr/local/bin/healthcheck.sh

# s6-overlay entrypoint
ENTRYPOINT ["/init"]
```

### 4.3 Build Arguments & Versions

| Argument | Default | Purpose |
|----------|---------|---------|
| `S6_OVERLAY_VERSION` | `3.2.0.2` | s6-overlay release |
| `MINIO_VERSION` | `RELEASE.2024-12-18T13-15-44Z` | MinIO server version |
| `TARGETARCH` | Auto-detected | Target architecture (amd64/arm64) |

### 4.4 Image Size Targets

| Component | Estimated Size |
|-----------|---------------|
| Base (Debian slim + s6) | ~90 MB |
| PostgreSQL 16 | ~120 MB |
| MinIO + mc | ~180 MB |
| Node.js runtime | ~40 MB |
| Application + deps | ~50 MB |
| **Total** | **~480 MB** |

---

## 5. s6-overlay Service Configuration

### 5.1 Service Dependency Graph

```
                    ┌─────────────┐
                    │  init-data  │ (oneshot)
                    └──────┬──────┘
                           │
              ┌────────────┼────────────┐
              ▼            │            ▼
       ┌───────────┐       │     ┌───────────┐
       │ postgres  │       │     │   minio   │ (longrun)
       │ (longrun) │       │     └─────┬─────┘
       └─────┬─────┘       │           │
             │             │           ▼
             ▼             │    ┌─────────────┐
      ┌─────────────┐      │    │ minio-init  │ (oneshot)
      │postgres-init│      │    └──────┬──────┘
      │  (oneshot)  │      │           │
      └──────┬──────┘      │           │
             │             │           │
             └─────────────┴───────────┘
                           │
                           ▼
                    ┌─────────────┐
                    │   nodejs    │ (longrun)
                    └─────────────┘
```

### 5.2 Service Definitions

#### init-data (oneshot)
**Purpose:** Create required directories with correct permissions

```bash
# /etc/s6-overlay/s6-rc.d/init-data/type
oneshot

# /etc/s6-overlay/s6-rc.d/init-data/up
#!/command/execlineb -P
foreground { mkdir -p /data/pg /data/minio }
foreground { chown -R postgres:postgres /data/pg }
chown -R appuser:appgroup /data/minio
```

#### postgres (longrun)
**Purpose:** Run PostgreSQL server

```bash
# /etc/s6-overlay/s6-rc.d/postgres/type
longrun

# /etc/s6-overlay/s6-rc.d/postgres/notification-fd
3

# /etc/s6-overlay/s6-rc.d/postgres/run
#!/command/execlineb -P
with-contenv
s6-notifyoncheck -d -n 300 -w 1000 -c "pg_isready -h /var/run/postgresql"
s6-setuidgid postgres
/usr/lib/postgresql/16/bin/postgres
  -D /data/pg
  -c config_file=/etc/postgresql.conf
  -c hba_file=/etc/pg_hba.conf
  -c unix_socket_directories=/var/run/postgresql

# /etc/s6-overlay/s6-rc.d/postgres/finish
#!/command/execlineb -S1
if { s6-test ${1} -ne 0 }
s6-svscanctl -t /run/service
```

#### postgres-init (oneshot)
**Purpose:** Initialize database if needed, run migrations

```bash
# /etc/s6-overlay/s6-rc.d/postgres-init/up
#!/bin/bash
set -e

# Check if database is initialized
if [ ! -f /data/pg/PG_VERSION ]; then
    echo "Initializing PostgreSQL database..."
    su - postgres -c "/usr/lib/postgresql/16/bin/initdb -D /data/pg"
fi

# Wait for PostgreSQL to be ready
until pg_isready -h /var/run/postgresql; do
    sleep 1
done

# Create database and user if they don't exist
su - postgres -c "psql -tc \"SELECT 1 FROM pg_database WHERE datname = '${POSTGRES_DB:-app}'\" | grep -q 1 || \
    psql -c \"CREATE DATABASE ${POSTGRES_DB:-app}\""

su - postgres -c "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname = '${POSTGRES_USER}'\" | grep -q 1 || \
    psql -c \"CREATE USER ${POSTGRES_USER} WITH PASSWORD '${POSTGRES_PASSWORD}'\""

su - postgres -c "psql -c \"GRANT ALL PRIVILEGES ON DATABASE ${POSTGRES_DB:-app} TO ${POSTGRES_USER}\""

echo "PostgreSQL initialization complete"
```

#### minio (longrun)
**Purpose:** Run MinIO server

```bash
# /etc/s6-overlay/s6-rc.d/minio/run
#!/command/execlineb -P
with-contenv
s6-notifyoncheck -d -n 300 -w 1000 -c "curl -sf http://localhost:9000/minio/health/live"
s6-setuidgid appuser
/usr/local/bin/minio server /data/minio
  --address :9000
  --console-address :9001
```

#### minio-init (oneshot)
**Purpose:** Create default bucket

```bash
# /etc/s6-overlay/s6-rc.d/minio-init/up
#!/bin/bash
set -e

# Wait for MinIO to be ready
until curl -sf http://localhost:9000/minio/health/live > /dev/null; do
    sleep 1
done

# Configure mc alias
mc alias set local http://localhost:9000 "${MINIO_ROOT_USER}" "${MINIO_ROOT_PASSWORD}"

# Create default bucket if it doesn't exist
mc mb --ignore-existing "local/${MINIO_BUCKET:-uploads}"

echo "MinIO initialization complete"
```

#### nodejs (longrun)
**Purpose:** Run Node.js application

```bash
# /etc/s6-overlay/s6-rc.d/nodejs/run
#!/command/execlineb -P
with-contenv
s6-setuidgid appuser
cd /app
/usr/local/bin/node dist/index.js

# /etc/s6-overlay/s6-rc.d/nodejs/finish
#!/command/execlineb -S1
if { s6-test ${1} -ne 0 }
s6-svscanctl -t /run/service
```

### 5.3 s6-overlay Environment Variables

| Variable | Value | Purpose |
|----------|-------|---------|
| `S6_KEEP_ENV` | `1` | Pass Docker env vars to services |
| `S6_BEHAVIOUR_IF_STAGE2_FAILS` | `2` | Stop container if services fail |
| `S6_CMD_WAIT_FOR_SERVICES_MAXTIME` | `60000` | 60s timeout for service startup |
| `S6_KILL_GRACETIME` | `5000` | 5s grace period for SIGTERM |

---

## 6. Database Schema Design

### 6.1 Core Tables

```sql
-- Migration: 001_initial_schema.sql

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Files metadata table
CREATE TABLE files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    original_name VARCHAR(255) NOT NULL,
    storage_key VARCHAR(512) NOT NULL UNIQUE,
    mime_type VARCHAR(127) NOT NULL,
    size_bytes BIGINT NOT NULL,
    checksum_sha256 CHAR(64),
    bucket VARCHAR(63) NOT NULL DEFAULT 'uploads',
    uploaded_by VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Resources table (generic entity)
CREATE TABLE resources (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    type VARCHAR(63) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    data JSONB DEFAULT '{}',
    status VARCHAR(31) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- File-Resource association (many-to-many)
CREATE TABLE resource_files (
    resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    relationship VARCHAR(63) DEFAULT 'attachment',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (resource_id, file_id)
);

-- Indexes for common queries
CREATE INDEX idx_files_created_at ON files(created_at DESC);
CREATE INDEX idx_files_mime_type ON files(mime_type);
CREATE INDEX idx_files_bucket ON files(bucket);

CREATE INDEX idx_resources_type ON resources(type);
CREATE INDEX idx_resources_status ON resources(status);
CREATE INDEX idx_resources_created_at ON resources(created_at DESC);
CREATE INDEX idx_resources_data ON resources USING GIN (data);

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply trigger to tables
CREATE TRIGGER update_files_updated_at
    BEFORE UPDATE ON files
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_resources_updated_at
    BEFORE UPDATE ON resources
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
```

### 6.2 Kysely Type Definitions

```typescript
// src/db/types.ts
import { Generated, ColumnType } from 'kysely';

export interface Database {
  files: FilesTable;
  resources: ResourcesTable;
  resource_files: ResourceFilesTable;
}

export interface FilesTable {
  id: Generated<string>;
  original_name: string;
  storage_key: string;
  mime_type: string;
  size_bytes: number;
  checksum_sha256: string | null;
  bucket: string;
  uploaded_by: string | null;
  metadata: Record<string, unknown>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ResourcesTable {
  id: Generated<string>;
  type: string;
  name: string;
  description: string | null;
  data: Record<string, unknown>;
  status: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ResourceFilesTable {
  resource_id: string;
  file_id: string;
  relationship: string;
  created_at: Generated<Date>;
}
```

### 6.3 Connection Configuration

```typescript
// src/db/connection.ts
import { Pool, PoolConfig } from 'pg';
import { Kysely, PostgresDialect } from 'kysely';
import { Database } from './types';
import { config } from '../config';

const poolConfig: PoolConfig = {
  host: config.database.host,
  port: config.database.port,
  database: config.database.name,
  user: config.database.user,
  password: config.database.password,
  max: 20,                    // Maximum pool size
  idleTimeoutMillis: 30000,   // Close idle connections after 30s
  connectionTimeoutMillis: 5000, // Fail fast on connection issues
};

// Use Unix socket if available (internal container communication)
if (config.database.socketPath) {
  poolConfig.host = config.database.socketPath;
  delete poolConfig.port;
}

const pool = new Pool(poolConfig);

export const db = new Kysely<Database>({
  dialect: new PostgresDialect({ pool }),
});

export { pool };
```

---

## 7. MinIO Organization Strategy

### 7.1 Bucket Structure

```
MinIO Storage
├── uploads/                  # Default bucket for user uploads
│   ├── {year}/
│   │   ├── {month}/
│   │   │   ├── {day}/
│   │   │   │   └── {uuid}_{original_filename}
│   │   │   │       (e.g., 2026/01/16/a1b2c3d4_document.pdf)
│
├── processed/                # For processed/transformed files
│   └── {same structure as uploads}
│
└── temp/                     # Temporary files (auto-cleanup)
    └── {uuid}/               # Session-based temp storage
```

### 7.2 Storage Key Generation

```typescript
// src/storage/operations.ts
import { v4 as uuidv4 } from 'uuid';

export function generateStorageKey(
  originalName: string,
  bucket: string = 'uploads'
): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  const uuid = uuidv4().replace(/-/g, '').substring(0, 12);

  // Sanitize filename
  const sanitized = originalName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .substring(0, 100);

  return `${year}/${month}/${day}/${uuid}_${sanitized}`;
}
```

### 7.3 Bucket Policies

```json
{
  "uploads": {
    "versioning": false,
    "lifecycle": {
      "rules": []
    },
    "access": "private"
  },
  "processed": {
    "versioning": false,
    "lifecycle": {
      "rules": []
    },
    "access": "private"
  },
  "temp": {
    "versioning": false,
    "lifecycle": {
      "rules": [
        {
          "id": "auto-cleanup",
          "status": "Enabled",
          "expiration": {
            "days": 1
          }
        }
      ]
    },
    "access": "private"
  }
}
```

### 7.4 MinIO Client Configuration

```typescript
// src/storage/client.ts
import { S3Client } from '@aws-sdk/client-s3';
import { config } from '../config';

export const s3Client = new S3Client({
  endpoint: config.storage.endpoint,
  region: 'us-east-1', // Required but ignored by MinIO
  credentials: {
    accessKeyId: config.storage.accessKey,
    secretAccessKey: config.storage.secretKey,
  },
  forcePathStyle: true, // Required for MinIO
});
```

---

## 8. API Route Structure

### 8.1 Route Organization

| Method | Path | Handler | Description |
|--------|------|---------|-------------|
| GET | `/health` | health.routes | Service health check |
| GET | `/ready` | health.routes | Readiness probe |
| GET | `/api/files` | files.routes | List files (paginated) |
| POST | `/api/files` | files.routes | Upload file |
| GET | `/api/files/:id` | files.routes | Download file |
| GET | `/api/files/:id/meta` | files.routes | Get file metadata |
| DELETE | `/api/files/:id` | files.routes | Delete file |
| GET | `/api/resources` | resources.routes | List resources (paginated) |
| POST | `/api/resources` | resources.routes | Create resource |
| GET | `/api/resources/:id` | resources.routes | Get resource |
| PUT | `/api/resources/:id` | resources.routes | Update resource |
| DELETE | `/api/resources/:id` | resources.routes | Delete resource |

### 8.2 Route Registration Pattern

```typescript
// src/routes/index.ts
import { FastifyInstance } from 'fastify';
import healthRoutes from './health.routes';
import filesRoutes from './files.routes';
import resourcesRoutes from './resources.routes';

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  // Health routes (no prefix)
  await app.register(healthRoutes);

  // API routes
  await app.register(filesRoutes, { prefix: '/api/files' });
  await app.register(resourcesRoutes, { prefix: '/api/resources' });
}
```

### 8.3 Health Check Response Format

```typescript
// GET /health
interface HealthResponse {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  uptime: number;
  services: {
    database: 'up' | 'down';
    storage: 'up' | 'down';
  };
  version: string;
}

// GET /ready
interface ReadyResponse {
  ready: boolean;
}
```

### 8.4 Pagination Pattern

```typescript
// Query parameters
interface PaginationQuery {
  page?: number;      // Default: 1
  limit?: number;     // Default: 20, Max: 100
  sort?: string;      // Field to sort by
  order?: 'asc' | 'desc';
}

// Response envelope
interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}
```

---

## 9. Environment Variable Handling

### 9.1 Configuration Schema

```typescript
// src/config/env.ts
import { Type, Static } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';

const EnvSchema = Type.Object({
  // Application
  NODE_ENV: Type.Union([
    Type.Literal('development'),
    Type.Literal('production'),
    Type.Literal('test'),
  ], { default: 'development' }),
  PORT: Type.Number({ default: 3000, minimum: 1, maximum: 65535 }),
  LOG_LEVEL: Type.Union([
    Type.Literal('fatal'),
    Type.Literal('error'),
    Type.Literal('warn'),
    Type.Literal('info'),
    Type.Literal('debug'),
    Type.Literal('trace'),
  ], { default: 'info' }),

  // Database
  POSTGRES_USER: Type.String({ minLength: 1 }),
  POSTGRES_PASSWORD: Type.String({ minLength: 1 }),
  POSTGRES_DB: Type.String({ default: 'app' }),
  POSTGRES_HOST: Type.String({ default: '/var/run/postgresql' }),
  POSTGRES_PORT: Type.Number({ default: 5432 }),

  // MinIO
  MINIO_ROOT_USER: Type.String({ minLength: 3 }),
  MINIO_ROOT_PASSWORD: Type.String({ minLength: 8 }),
  MINIO_ENDPOINT: Type.String({ default: 'http://localhost:9000' }),
  MINIO_BUCKET: Type.String({ default: 'uploads' }),

  // Optional
  CORS_ORIGIN: Type.String({ default: '*' }),
  MAX_FILE_SIZE: Type.Number({ default: 52428800 }), // 50MB
});

export type EnvConfig = Static<typeof EnvSchema>;

export function validateEnv(): EnvConfig {
  const env = {
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : undefined,
    LOG_LEVEL: process.env.LOG_LEVEL,
    POSTGRES_USER: process.env.POSTGRES_USER,
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD,
    POSTGRES_DB: process.env.POSTGRES_DB,
    POSTGRES_HOST: process.env.POSTGRES_HOST,
    POSTGRES_PORT: process.env.POSTGRES_PORT ? parseInt(process.env.POSTGRES_PORT, 10) : undefined,
    MINIO_ROOT_USER: process.env.MINIO_ROOT_USER,
    MINIO_ROOT_PASSWORD: process.env.MINIO_ROOT_PASSWORD,
    MINIO_ENDPOINT: process.env.MINIO_ENDPOINT,
    MINIO_BUCKET: process.env.MINIO_BUCKET,
    CORS_ORIGIN: process.env.CORS_ORIGIN,
    MAX_FILE_SIZE: process.env.MAX_FILE_SIZE ? parseInt(process.env.MAX_FILE_SIZE, 10) : undefined,
  };

  // Apply defaults
  const config = Value.Default(EnvSchema, env) as EnvConfig;

  // Validate
  if (!Value.Check(EnvSchema, config)) {
    const errors = [...Value.Errors(EnvSchema, config)];
    const messages = errors.map(e => `${e.path}: ${e.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${messages}`);
  }

  return config;
}
```

### 9.2 .env.example

```bash
# Application
NODE_ENV=development
PORT=3000
LOG_LEVEL=info

# PostgreSQL (REQUIRED)
POSTGRES_USER=appuser
POSTGRES_PASSWORD=change_me_in_production
POSTGRES_DB=app
# POSTGRES_HOST=/var/run/postgresql  # Unix socket (default in container)
# POSTGRES_PORT=5432                  # TCP port (when using host)

# MinIO (REQUIRED)
MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=change_me_in_production
MINIO_ENDPOINT=http://localhost:9000
MINIO_BUCKET=uploads

# Optional
CORS_ORIGIN=*
MAX_FILE_SIZE=52428800
```

### 9.3 Secret Handling Best Practices

1. **Never commit `.env` files** - Use `.env.example` as template
2. **Use Docker secrets in production** - Mount secrets as files
3. **Validate at startup** - Fail fast with clear error messages
4. **No defaults for secrets** - `POSTGRES_PASSWORD` must be provided
5. **Minimum length requirements** - Enforce password complexity

---

## 10. Error Handling Patterns

### 10.1 Custom Error Classes

```typescript
// src/utils/errors.ts
export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public code: string = 'INTERNAL_ERROR',
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
    Error.captureStackTrace(this, this.constructor);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super(
      id ? `${resource} with id '${id}' not found` : `${resource} not found`,
      404,
      'NOT_FOUND',
      { resource, id }
    );
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 400, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 409, 'CONFLICT', details);
    this.name = 'ConflictError';
  }
}

export class StorageError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 502, 'STORAGE_ERROR', details);
    this.name = 'StorageError';
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 503, 'DATABASE_ERROR', details);
    this.name = 'DatabaseError';
  }
}
```

### 10.2 Global Error Handler Plugin

```typescript
// src/plugins/error-handler.plugin.ts
import { FastifyInstance, FastifyError } from 'fastify';
import fp from 'fastify-plugin';
import { AppError } from '../utils/errors';

async function errorHandlerPlugin(app: FastifyInstance): Promise<void> {
  app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
    const { log } = request;

    // Handle custom AppError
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

    // Handle Fastify validation errors
    if (error.validation) {
      log.warn({ err: error }, 'Validation error');
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: error.validation,
        },
      });
    }

    // Handle unexpected errors
    log.error({ err: error }, 'Unexpected error');

    // Don't leak error details in production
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
```

### 10.3 Error Response Format

```typescript
// All error responses follow this structure
interface ErrorResponse {
  error: {
    code: string;           // Machine-readable error code
    message: string;        // Human-readable message
    details?: unknown;      // Additional context (validation errors, etc.)
  };
}

// Examples:
// 400 - Validation Error
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "path": "/body/name", "message": "must be string" }
    ]
  }
}

// 404 - Not Found
{
  "error": {
    "code": "NOT_FOUND",
    "message": "File with id 'abc123' not found",
    "details": { "resource": "File", "id": "abc123" }
  }
}

// 500 - Internal Error (production)
{
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "Internal server error"
  }
}
```

---

## 11. Logging Strategy

### 11.1 Pino Logger Configuration

```typescript
// src/utils/logger.ts
import pino, { Logger, LoggerOptions } from 'pino';
import { config } from '../config';

const options: LoggerOptions = {
  level: config.logLevel,

  // Structured logging base properties
  base: {
    service: 'nodejs-app',
    version: process.env.npm_package_version || '0.0.0',
  },

  // Timestamp format
  timestamp: pino.stdTimeFunctions.isoTime,

  // Redact sensitive fields
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'password',
      'secret',
      'token',
    ],
    remove: true,
  },
};

// Pretty print in development
if (config.nodeEnv === 'development') {
  options.transport = {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'HH:MM:ss.l',
      ignore: 'pid,hostname',
    },
  };
}

export const logger: Logger = pino(options);
```

### 11.2 Request Logging

```typescript
// Fastify automatically logs requests with pino
// Configuration in app.ts:

const app = fastify({
  logger: {
    level: config.logLevel,
    // Customize request serialization
    serializers: {
      req(request) {
        return {
          method: request.method,
          url: request.url,
          path: request.routerPath,
          parameters: request.params,
          headers: request.headers,
        };
      },
      res(reply) {
        return {
          statusCode: reply.statusCode,
        };
      },
    },
  },
  // Generate request IDs
  genReqId: () => crypto.randomUUID(),
});
```

### 11.3 Log Levels & Usage

| Level | When to Use | Example |
|-------|-------------|---------|
| `fatal` | Application cannot continue | Database connection permanently lost |
| `error` | Error that needs attention | Unhandled exception, external service failure |
| `warn` | Potentially problematic | Rate limit approached, deprecated API used |
| `info` | Normal operations | Service started, request completed |
| `debug` | Development details | Query execution, cache hits/misses |
| `trace` | Very verbose | Request/response bodies, internal state |

### 11.4 Log Output Format (Production)

```json
{
  "level": 30,
  "time": "2026-01-16T10:30:45.123Z",
  "service": "nodejs-app",
  "version": "1.0.0",
  "reqId": "abc123-def456",
  "req": {
    "method": "POST",
    "url": "/api/files",
    "path": "/api/files"
  },
  "res": {
    "statusCode": 201
  },
  "responseTime": 45,
  "msg": "request completed"
}
```

### 11.5 Log Aggregation

All services write to stdout/stderr, which s6-overlay captures and forwards to container stdout:

```
Container stdout
├── PostgreSQL logs (prefixed with [postgres])
├── MinIO logs (prefixed with [minio])
└── Node.js logs (JSON format)
```

---

## 12. File Naming Conventions

### 12.1 TypeScript/JavaScript Files

| Type | Pattern | Example |
|------|---------|---------|
| Entry point | `index.ts` | `src/index.ts` |
| Routes | `{domain}.routes.ts` | `files.routes.ts` |
| Services | `{domain}.service.ts` | `file.service.ts` |
| Schemas | `{domain}.schemas.ts` | `file.schemas.ts` |
| Plugins | `{name}.plugin.ts` | `database.plugin.ts` |
| Utilities | `{purpose}.ts` | `logger.ts`, `errors.ts` |
| Types | `{domain}.d.ts` or `types.ts` | `fastify.d.ts` |
| Tests | `{name}.test.ts` | `files.test.ts` |
| Config | `{area}.ts` | `database.ts` |
| Migrations | `{number}_{description}.ts` | `001_initial_schema.ts` |

### 12.2 Docker & Configuration Files

| Type | Pattern | Example |
|------|---------|---------|
| Dockerfile | `Dockerfile` | `Dockerfile` |
| Compose | `docker-compose.{env}.yml` | `docker-compose.dev.yml` |
| s6 services | lowercase, no extension | `postgres`, `minio` |
| Shell scripts | `{purpose}.sh` | `healthcheck.sh` |
| Config files | `{service}.conf` | `postgresql.conf` |

### 12.3 General Rules

1. **Use kebab-case for file names** when they map to URL paths
2. **Use camelCase for TypeScript files** that export classes/functions
3. **Migrations are numbered** with 3-digit padding (001, 002, etc.)
4. **Test files mirror source files** (`src/services/file.service.ts` -> `tests/unit/services/file.service.test.ts`)
5. **No spaces or special characters** in any file names

---

## 13. Security Considerations

### 13.1 Container Security

| Measure | Implementation |
|---------|---------------|
| Non-root user | `appuser` (UID 1000) runs Node.js and MinIO |
| Read-only root | Application code mounted read-only in production |
| No shell in prod | Consider removing shell in hardened builds |
| Secret handling | Use Docker secrets, not env vars in compose files |
| Network isolation | Only expose necessary ports (3000, optionally 9001) |

### 13.2 Application Security

| Measure | Implementation |
|---------|---------------|
| Input validation | TypeBox schemas validate all inputs |
| SQL injection | Kysely parameterized queries |
| File upload limits | Max file size enforced at Fastify level |
| CORS | Configurable origin restrictions |
| Security headers | @fastify/helmet for security headers |
| Rate limiting | Consider @fastify/rate-limit for production |

### 13.3 Database Security

| Measure | Implementation |
|---------|---------------|
| Unix socket auth | Internal communication uses Unix sockets |
| No external access | PostgreSQL port not exposed |
| Least privilege | App user has only necessary permissions |
| Password requirements | Minimum length validated at startup |

---

## 14. Performance Guidelines

### 14.1 Database Performance

| Guideline | Rationale |
|-----------|-----------|
| Connection pool size: 20 | Balance between concurrency and resource usage |
| Query timeout: 30s | Prevent runaway queries |
| Use `EXPLAIN ANALYZE` | Profile slow queries during development |
| Index JSONB fields | Use GIN indexes for `data` column queries |
| Pagination required | Never return unbounded result sets |

### 14.2 File Upload Performance

| Guideline | Rationale |
|-----------|-----------|
| Stream to MinIO | Don't buffer files in memory |
| 50MB default limit | Configurable via `MAX_FILE_SIZE` |
| Chunked uploads | Large files use multipart upload |
| Background processing | Heavy processing should be async |

### 14.3 General Performance

| Guideline | Rationale |
|-----------|-----------|
| JSON schema caching | Fastify compiles schemas once |
| Keep-alive connections | HTTP keep-alive for client connections |
| Compression | Enable for responses > 1KB |
| Health check caching | Cache dependency checks for 5s |

### 14.4 Resource Limits

| Resource | Limit | Rationale |
|----------|-------|-----------|
| Max connections | 100+ concurrent | PostgreSQL pool + Fastify handling |
| Memory target | < 1GB total | PostgreSQL ~256MB, Node ~384MB, MinIO ~256MB |
| Startup time | < 30s | s6-overlay timeout configuration |

---

## Appendix A: Decision Log

| Date | Decision | Alternatives Considered | Rationale |
|------|----------|------------------------|-----------|
| 2026-01-16 | Fastify over Express | Express, Koa, Hapi | Performance, built-in validation, TypeScript |
| 2026-01-16 | pg + Kysely over Prisma | Prisma, TypeORM, Drizzle | Lighter weight, no code gen, full SQL control |
| 2026-01-16 | AWS SDK v3 over MinIO client | MinIO JS, minio-js | S3 compatibility, portability, better types |
| 2026-01-16 | s6-overlay over supervisord | supervisord, tini + bash | Purpose-built for containers, dependency ordering |
| 2026-01-16 | Debian over Alpine | Alpine, Ubuntu | glibc compatibility, PostgreSQL stability |

---

## Appendix B: References

- [Fastify Documentation](https://fastify.dev/docs/latest/)
- [s6-overlay Documentation](https://github.com/just-containers/s6-overlay)
- [Kysely Documentation](https://kysely.dev/)
- [MinIO Docker Documentation](https://min.io/docs/minio/container/index.html)
- [PostgreSQL 16 Documentation](https://www.postgresql.org/docs/16/)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)

---

**Document Status:** COMPLETE
**Next Steps:** Proceed to Phase 2 - Docker Infrastructure Implementation
