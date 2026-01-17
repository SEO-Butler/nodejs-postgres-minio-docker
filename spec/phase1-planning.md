# Phase 1: Comprehensive Project Planning
## Node.js + PostgreSQL + MinIO Single Docker Container

**Document Version:** 1.0
**Created:** 2026-01-16
**Author:** Senior Project Coordinator
**Status:** COMPLETE

---

## Executive Summary

This document provides the complete phase breakdown for developing a self-contained Docker container running Node.js, PostgreSQL, and MinIO. The project is scoped for small-scale deployments and local development, explicitly excluding high-availability and horizontal scaling concerns.

**Estimated Total Duration:** 8-12 working days (assuming single developer with Docker/Node.js experience)

**Critical Success Factors:**
1. s6-overlay process supervision configured correctly (most common failure point)
2. Service startup ordering enforced properly
3. Data persistence working across container restarts
4. All environment variables properly propagated to services

---

## Table of Contents

1. [Phase Overview](#phase-overview)
2. [Phase 1: Planning and Architecture](#phase-1-planning-and-architecture-complete)
3. [Phase 2: Docker Infrastructure](#phase-2-docker-infrastructure)
4. [Phase 3: Node.js Application](#phase-3-nodejs-application)
5. [Phase 4: Integration and Testing](#phase-4-integration-and-testing)
6. [Phase 5: Documentation and Deployment](#phase-5-documentation-and-deployment)
7. [Critical Path Analysis](#critical-path-analysis)
8. [Risk Assessment](#risk-assessment)
9. [Team Allocation Recommendations](#team-allocation-recommendations)
10. [Decision Log](#decision-log)
11. [Appendices](#appendices)

---

## Phase Overview

```
Phase 1          Phase 2              Phase 3            Phase 4             Phase 5
Planning    -->  Docker Infra    -->  Node.js App   -->  Integration    -->  Deploy
(1-2 days)       (2-3 days)           (2-3 days)         (2-3 days)          (1-2 days)
                      |                    |                  |
                      v                    v                  v
               [Dockerfile]          [App Code]         [Tests Pass]
               [s6-overlay]          [API Routes]       [Health OK]
               [Services]            [DB Layer]         [Perf OK]
```

| Phase | Name | Duration | Dependencies | Exit Criteria |
|-------|------|----------|--------------|---------------|
| 1 | Planning and Architecture | 1-2 days | None | This document complete, architecture decisions finalized |
| 2 | Docker Infrastructure | 2-3 days | Phase 1 | Container builds, all 3 services start, logs visible |
| 3 | Node.js Application | 2-3 days | Phase 2 | API endpoints work, DB/MinIO connections established |
| 4 | Integration and Testing | 2-3 days | Phase 3 | All tests pass, performance benchmarks met |
| 5 | Documentation and Deployment | 1-2 days | Phase 4 | README complete, example deployments work |

---

## Phase 1: Planning and Architecture (COMPLETE)

### 1.1 Objective
Establish clear technical direction, identify risks, and create actionable task breakdowns for all subsequent phases.

### 1.2 Deliverables
- [x] This planning document (`/spec/phase1-planning.md`)
- [x] Risk assessment with mitigation strategies
- [x] Critical path identification
- [x] File structure definition
- [x] Technology decisions documented

### 1.3 Key Architecture Decisions

| Decision | Choice | Rationale | Alternatives Considered |
|----------|--------|-----------|------------------------|
| Base Image | `debian:bookworm-slim` | Smaller than Ubuntu, excellent package support, stable | `ubuntu:24.04` (larger), `alpine` (musl issues with Node native modules) |
| Process Supervisor | s6-overlay v3 | Modern, actively maintained, proper init system | supervisord (Python dep), runit (less flexible), systemd (heavyweight) |
| Node.js Framework | Fastify | Better performance than Express, built-in validation | Express (slower), Koa (smaller ecosystem) |
| Database Client | `pg` with manual pooling | Lightweight, no ORM overhead for simple CRUD | Prisma (too heavy for this scope), Knex (reasonable alternative) |
| MinIO Client | Official `minio` npm package | Direct from vendor, S3-compatible | `aws-sdk` (larger), `@aws-sdk/client-s3` (more complex) |

### 1.4 Directory Structure

```
/home/derick/2026Vibe/PROJECTS/260116Docker/
├── PRD.md                          # Product requirements (exists)
├── README.md                       # Project overview (to create in Phase 5)
├── .claude/                        # Agent configurations (exists)
│   └── agents/
├── spec/                           # Planning documentation
│   ├── DEV_Progress.md            # Progress tracker (exists)
│   ├── phase1-planning.md         # This document
│   ├── phase2-docker.md           # Docker phase details (to create)
│   ├── phase3-nodejs.md           # Node.js phase details (to create)
│   ├── phase4-integration.md      # Integration phase details (to create)
│   └── phase5-deployment.md       # Deployment phase details (to create)
├── docker/                         # Docker-related files
│   ├── Dockerfile                 # Multi-stage build file
│   ├── docker-compose.yml         # Production-like compose
│   ├── docker-compose.dev.yml     # Development overrides
│   └── rootfs/                    # s6-overlay filesystem overlay
│       └── etc/
│           ├── s6-overlay/
│           │   └── s6-rc.d/       # Service definitions
│           │       ├── user/
│           │       │   └── contents.d/
│           │       ├── init-postgres/
│           │       │   ├── type
│           │       │   ├── up
│           │       │   └── dependencies.d/
│           │       ├── postgres/
│           │       │   ├── type
│           │       │   ├── run
│           │       │   └── dependencies.d/
│           │       ├── init-minio/
│           │       │   ├── type
│           │       │   ├── up
│           │       │   └── dependencies.d/
│           │       ├── minio/
│           │       │   ├── type
│           │       │   ├── run
│           │       │   └── dependencies.d/
│           │       ├── init-app/
│           │       │   ├── type
│           │       │   ├── up
│           │       │   └── dependencies.d/
│           │       └── app/
│           │           ├── type
│           │           ├── run
│           │           └── dependencies.d/
│           └── cont-init.d/       # One-time initialization scripts
│               ├── 01-postgres-init
│               └── 02-minio-init
├── app/                            # Node.js application
│   ├── package.json
│   ├── package-lock.json
│   ├── src/
│   │   ├── index.js               # Application entry point
│   │   ├── config.js              # Environment configuration
│   │   ├── server.js              # Fastify server setup
│   │   ├── db/
│   │   │   ├── pool.js            # PostgreSQL connection pool
│   │   │   └── migrations/        # Database migrations
│   │   │       └── 001_initial.sql
│   │   ├── storage/
│   │   │   └── minio.js           # MinIO client wrapper
│   │   ├── routes/
│   │   │   ├── health.js          # Health check endpoints
│   │   │   ├── files.js           # File upload/download API
│   │   │   └── resources.js       # CRUD resource API
│   │   └── middleware/
│   │       └── logging.js         # Request logging
│   └── tests/
│       ├── integration/
│       │   ├── health.test.js
│       │   ├── files.test.js
│       │   └── resources.test.js
│       └── setup.js
└── scripts/                        # Utility scripts
    ├── build.sh                   # Build script
    ├── dev.sh                     # Development helper
    └── test.sh                    # Run tests
```

### 1.5 Success Criteria
- [x] All phases documented with clear deliverables
- [x] Risks identified and mitigation strategies defined
- [x] Critical path clearly marked
- [x] File structure agreed upon
- [x] Technology choices documented with rationale

---

## Phase 2: Docker Infrastructure

### 2.1 Objective
Create a working Docker container with s6-overlay managing PostgreSQL and MinIO services, with proper startup ordering and data persistence.

### 2.2 Prerequisites
- Docker Engine 24.0+ installed
- Understanding of s6-overlay v3 service structure

### 2.3 Bundle Breakdown

#### Bundle 2.1: Base Dockerfile (Estimated: 2-4 hours)

**Files to Create:**
- `/docker/Dockerfile` - Multi-stage build

**Tasks:**
1. Create multi-stage Dockerfile with stages:
   - `base`: Install s6-overlay, create app user, set up directories
   - `postgres`: Install PostgreSQL 16, configure for container use
   - `minio`: Download MinIO binary, set up directories
   - `node`: Install Node.js 20 LTS
   - `final`: Combine all stages, set entrypoint

**Key Configuration Points:**
```dockerfile
# s6-overlay version to use
ARG S6_OVERLAY_VERSION=3.1.6.2

# Critical: Architecture detection for s6 and MinIO downloads
ARG TARGETARCH

# Non-root user for application
ARG APP_USER=appuser
ARG APP_UID=1000
ARG APP_GID=1000
```

**Acceptance Criteria:**
- [ ] Image builds without errors
- [ ] Image size < 600MB (target 500MB)
- [ ] s6-overlay initializes and shows "ready" message
- [ ] Non-root user correctly created

**Blockers/Dependencies:**
- None (first task)

---

#### Bundle 2.2: s6-overlay Service Setup (Estimated: 3-5 hours)

**Files to Create:**
- `/docker/rootfs/etc/s6-overlay/s6-rc.d/` - Complete service tree

**Service Dependency Graph:**
```
                    ┌─────────────────────────────────────┐
                    │           Container Start           │
                    └─────────────────────────────────────┘
                                     │
                                     ▼
                    ┌─────────────────────────────────────┐
                    │         init-postgres (oneshot)      │
                    │    - Initialize data directory       │
                    │    - Create user/database            │
                    └─────────────────────────────────────┘
                                     │
                                     ▼
                    ┌─────────────────────────────────────┐
                    │         postgres (longrun)           │
                    │    - PostgreSQL server process       │
                    └─────────────────────────────────────┘
                                     │
                    ┌────────────────┴────────────────┐
                    │                                 │
                    ▼                                 ▼
    ┌──────────────────────────┐    ┌──────────────────────────┐
    │   init-minio (oneshot)   │    │   init-app (oneshot)     │
    │  - Create data directory │    │  - Wait for postgres     │
    │  - Set permissions       │    │  - Run migrations        │
    └──────────────────────────┘    └──────────────────────────┘
                    │                                 │
                    ▼                                 ▼
    ┌──────────────────────────┐    ┌──────────────────────────┐
    │     minio (longrun)      │    │      app (longrun)       │
    │  - MinIO server process  │    │  - Node.js application   │
    └──────────────────────────┘    └──────────────────────────┘
```

**Critical s6-overlay Configuration:**

For each `longrun` service, create these files:
```
service-name/
├── type           # Contains: "longrun"
├── run            # Executable script that runs the service
├── finish         # (optional) Cleanup on service stop
└── dependencies.d/
    └── base       # Empty file = depends on "base" service
```

For each `oneshot` service (initialization):
```
service-name/
├── type           # Contains: "oneshot"
├── up             # Script to run once
└── dependencies.d/
    └── postgres   # Empty file = depends on "postgres" service
```

**PostgreSQL Service Run Script (`postgres/run`):**
```bash
#!/command/execlineb -P
with-contenv
s6-setuidgid postgres
postgres -D /data/pg
```

**MinIO Service Run Script (`minio/run`):**
```bash
#!/command/execlineb -P
with-contenv
s6-setuidgid appuser
minio server /data/minio --console-address ":9001"
```

**Node.js App Service Run Script (`app/run`):**
```bash
#!/command/execlineb -P
with-contenv
s6-setuidgid appuser
cd /app
exec node src/index.js
```

**Acceptance Criteria:**
- [ ] PostgreSQL starts first, waits for data directory initialization
- [ ] MinIO starts after PostgreSQL is running
- [ ] Node.js app starts after both services are healthy
- [ ] Services restart automatically if they crash
- [ ] Logs from all services visible via `docker logs`

**Blockers/Dependencies:**
- Requires Bundle 2.1 (Dockerfile base)

---

#### Bundle 2.3: PostgreSQL Configuration (Estimated: 2-3 hours)

**Files to Create:**
- `/docker/rootfs/etc/cont-init.d/01-postgres-init` - First-run initialization

**Initialization Script Tasks:**
1. Check if `/data/pg` is empty (first run)
2. If empty, run `initdb` to create cluster
3. Create application user and database from environment variables
4. Configure `pg_hba.conf` for local trust authentication
5. Set permissions correctly

**PostgreSQL Configuration for Container:**
```
# postgresql.conf additions for container use
listen_addresses = 'localhost'
unix_socket_directories = '/var/run/postgresql'
max_connections = 50
shared_buffers = 128MB
```

**Environment Variables Required:**
- `POSTGRES_USER` - Database username
- `POSTGRES_PASSWORD` - Database password
- `POSTGRES_DB` - Database name (default: `app`)

**Acceptance Criteria:**
- [ ] Database initializes on first run
- [ ] Database persists across container restarts
- [ ] Credentials from environment variables work
- [ ] Connection via Unix socket works

**Blockers/Dependencies:**
- Requires Bundle 2.2 (s6 service structure)

---

#### Bundle 2.4: MinIO Configuration (Estimated: 1-2 hours)

**Files to Create:**
- `/docker/rootfs/etc/cont-init.d/02-minio-init` - First-run initialization

**Initialization Script Tasks:**
1. Create `/data/minio` directory if not exists
2. Set ownership to `appuser`
3. Create default bucket using `mc` (MinIO client) if bucket doesn't exist

**Environment Variables Required:**
- `MINIO_ROOT_USER` - Access key
- `MINIO_ROOT_PASSWORD` - Secret key
- `MINIO_BUCKET` - Default bucket name (default: `uploads`)

**Acceptance Criteria:**
- [ ] MinIO starts and serves on port 9000
- [ ] Console available on port 9001 (if exposed)
- [ ] Default bucket created automatically
- [ ] Data persists across container restarts

**Blockers/Dependencies:**
- Requires Bundle 2.2 (s6 service structure)
- Can be developed in parallel with Bundle 2.3

---

### 2.4 Phase 2 Integration Test

Before proceeding to Phase 3, verify:

```bash
# Build the image
docker build -t myapp:test -f docker/Dockerfile .

# Run with required environment variables
docker run -d --name myapp-test \
  -p 3000:3000 \
  -p 9001:9001 \
  -v myapp_test_data:/data \
  -e POSTGRES_USER=testuser \
  -e POSTGRES_PASSWORD=testpass \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=miniosecret \
  myapp:test

# Verify all services are running
docker exec myapp-test s6-rc -a list
# Should show: postgres, minio, app all as "up"

# Verify PostgreSQL
docker exec myapp-test psql -U testuser -d app -c "SELECT 1"

# Verify MinIO
docker exec myapp-test mc alias set local http://localhost:9000 minioadmin miniosecret
docker exec myapp-test mc ls local/uploads

# Check logs for errors
docker logs myapp-test
```

### 2.5 Phase 2 Success Criteria

| Criterion | Validation Method |
|-----------|-------------------|
| Container builds in < 5 minutes | Time the build |
| Image size < 600MB | `docker images myapp:test` |
| PostgreSQL accessible | `psql` connection test |
| MinIO accessible | `mc` connection test |
| Services restart on failure | Kill process, observe restart |
| Logs aggregated to stdout | `docker logs` shows all services |
| Data persists | Stop/start container, verify data |

---

## Phase 3: Node.js Application

### 3.1 Objective
Develop the Node.js web application with Fastify, including database layer, MinIO integration, and all required API endpoints.

### 3.2 Prerequisites
- Phase 2 complete (working container with services)
- Node.js 20 LTS installed locally (for development)

### 3.3 Bundle Breakdown

#### Bundle 3.1: Project Setup (Estimated: 1-2 hours)

**Files to Create:**
- `/app/package.json`
- `/app/src/index.js`
- `/app/src/config.js`
- `/app/src/server.js`

**package.json Dependencies:**
```json
{
  "name": "myapp",
  "version": "1.0.0",
  "type": "module",
  "main": "src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch src/index.js",
    "test": "node --test tests/**/*.test.js"
  },
  "dependencies": {
    "fastify": "^4.25.0",
    "@fastify/multipart": "^8.1.0",
    "pg": "^8.11.0",
    "minio": "^7.1.0"
  },
  "devDependencies": {
    "undici": "^6.0.0"
  }
}
```

**Configuration Module (`config.js`):**
```javascript
// All configuration from environment variables
export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  postgres: {
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB || 'app',
    host: process.env.POSTGRES_HOST || '/var/run/postgresql',
    // Use Unix socket when host starts with /
  },

  minio: {
    endPoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT || '9000', 10),
    accessKey: process.env.MINIO_ROOT_USER,
    secretKey: process.env.MINIO_ROOT_PASSWORD,
    bucket: process.env.MINIO_BUCKET || 'uploads',
    useSSL: false
  }
};
```

**Acceptance Criteria:**
- [ ] Application starts without errors
- [ ] Configuration loads from environment variables
- [ ] Fastify server responds to requests

**Blockers/Dependencies:**
- None within Phase 3

---

#### Bundle 3.2: Database Layer (Estimated: 2-3 hours)

**Files to Create:**
- `/app/src/db/pool.js`
- `/app/src/db/migrations/001_initial.sql`

**Connection Pool (`pool.js`):**
```javascript
import pg from 'pg';
import { config } from '../config.js';

const pool = new pg.Pool({
  user: config.postgres.user,
  password: config.postgres.password,
  database: config.postgres.database,
  host: config.postgres.host,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Retry logic for startup
export async function waitForDatabase(maxRetries = 10, delayMs = 1000) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      await pool.query('SELECT 1');
      return true;
    } catch (err) {
      console.log(`Waiting for database... (${i + 1}/${maxRetries})`);
      await new Promise(r => setTimeout(r, delayMs));
    }
  }
  throw new Error('Database connection failed after max retries');
}

export { pool };
```

**Initial Migration (`001_initial.sql`):**
```sql
-- Resources table for CRUD operations
CREATE TABLE IF NOT EXISTS resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Files metadata table
CREATE TABLE IF NOT EXISTS files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename VARCHAR(255) NOT NULL,
  mimetype VARCHAR(100),
  size BIGINT,
  storage_key VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for common queries
CREATE INDEX IF NOT EXISTS idx_resources_created_at ON resources(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_files_created_at ON files(created_at DESC);
```

**Acceptance Criteria:**
- [ ] Connection pool works with Unix socket
- [ ] Retry logic handles PostgreSQL still starting
- [ ] Migrations run on application startup
- [ ] Connection errors handled gracefully

**Blockers/Dependencies:**
- Requires Bundle 3.1 (project setup)

---

#### Bundle 3.3: MinIO Integration (Estimated: 2-3 hours)

**Files to Create:**
- `/app/src/storage/minio.js`

**MinIO Client Wrapper:**
```javascript
import * as Minio from 'minio';
import { config } from '../config.js';

const minioClient = new Minio.Client({
  endPoint: config.minio.endPoint,
  port: config.minio.port,
  useSSL: config.minio.useSSL,
  accessKey: config.minio.accessKey,
  secretKey: config.minio.secretKey,
});

export async function waitForMinio(maxRetries = 10, delayMs = 1000) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      await minioClient.bucketExists(config.minio.bucket);
      return true;
    } catch (err) {
      console.log(`Waiting for MinIO... (${i + 1}/${maxRetries})`);
      await new Promise(r => setTimeout(r, delayMs));
    }
  }
  throw new Error('MinIO connection failed after max retries');
}

export async function uploadFile(key, stream, size, mimetype) {
  const metadata = { 'Content-Type': mimetype };
  await minioClient.putObject(config.minio.bucket, key, stream, size, metadata);
  return key;
}

export async function downloadFile(key) {
  return minioClient.getObject(config.minio.bucket, key);
}

export async function deleteFile(key) {
  await minioClient.removeObject(config.minio.bucket, key);
}

export async function fileExists(key) {
  try {
    await minioClient.statObject(config.minio.bucket, key);
    return true;
  } catch (err) {
    if (err.code === 'NotFound') return false;
    throw err;
  }
}

export { minioClient };
```

**Acceptance Criteria:**
- [ ] Connection to MinIO established
- [ ] File upload works
- [ ] File download works
- [ ] File deletion works
- [ ] Retry logic handles MinIO still starting

**Blockers/Dependencies:**
- Requires Bundle 3.1 (project setup)
- Can be developed in parallel with Bundle 3.2

---

#### Bundle 3.4: API Endpoints (Estimated: 3-4 hours)

**Files to Create:**
- `/app/src/routes/health.js`
- `/app/src/routes/files.js`
- `/app/src/routes/resources.js`

**Health Check Routes (`health.js`):**
```javascript
// GET /health - Basic health check with service status
// GET /ready - Readiness probe for orchestrators
```

**File Routes (`files.js`):**
```javascript
// POST /api/files - Upload file (multipart/form-data)
// GET /api/files - List files (paginated: ?page=1&limit=20)
// GET /api/files/:id - Download file
// DELETE /api/files/:id - Delete file
```

**Resource Routes (`resources.js`):**
```javascript
// POST /api/resources - Create resource
// GET /api/resources - List resources (paginated: ?page=1&limit=20)
// GET /api/resources/:id - Get single resource
// PUT /api/resources/:id - Update resource
// DELETE /api/resources/:id - Delete resource
```

**Pagination Response Format:**
```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "pages": 5
  }
}
```

**Acceptance Criteria:**
- [ ] All endpoints respond correctly
- [ ] Proper HTTP status codes (201 for create, 204 for delete)
- [ ] Validation errors return 400 with details
- [ ] Not found returns 404
- [ ] Pagination works correctly
- [ ] File uploads handle large files (stream, don't buffer)

**Blockers/Dependencies:**
- Requires Bundle 3.2 (database layer)
- Requires Bundle 3.3 (MinIO integration)

---

#### Bundle 3.5: Middleware and Error Handling (Estimated: 1-2 hours)

**Files to Create:**
- `/app/src/middleware/logging.js`
- `/app/src/middleware/errorHandler.js`

**Logging Middleware:**
```javascript
// Request logging with timing
// Format: [timestamp] METHOD /path STATUS duration_ms
```

**Error Handler:**
```javascript
// Global error handler
// - Log errors with stack traces
- Return appropriate HTTP status
// - Don't leak internal details in production
```

**Graceful Shutdown:**
```javascript
// Handle SIGTERM
// 1. Stop accepting new requests
// 2. Wait for in-flight requests to complete (timeout: 30s)
// 3. Close database pool
// 4. Exit
```

**Acceptance Criteria:**
- [ ] All requests logged with timing
- [ ] Errors logged with stack traces
- [ ] Graceful shutdown completes cleanly
- [ ] No unhandled promise rejections

**Blockers/Dependencies:**
- Requires Bundle 3.1 (server setup)

---

### 3.4 Phase 3 Success Criteria

| Criterion | Validation Method |
|-----------|-------------------|
| All endpoints respond | curl/HTTP client tests |
| Health check accurate | `/health` shows real service status |
| CRUD operations work | POST, GET, PUT, DELETE resources |
| File upload/download works | Upload file, download same file |
| Graceful shutdown works | Send SIGTERM, verify clean exit |
| Retry logic works | Start app before services, observe retries |

---

## Phase 4: Integration and Testing

### 4.1 Objective
Verify all components work together correctly, establish test suite, and validate performance requirements.

### 4.2 Prerequisites
- Phase 3 complete (working application)
- Container can be built and run

### 4.3 Bundle Breakdown

#### Bundle 4.1: Integration Test Suite (Estimated: 3-4 hours)

**Files to Create:**
- `/app/tests/setup.js`
- `/app/tests/integration/health.test.js`
- `/app/tests/integration/files.test.js`
- `/app/tests/integration/resources.test.js`

**Test Setup (`setup.js`):**
```javascript
// - Start test container if not running
// - Wait for services to be ready
// - Clear test data between runs
// - Provide test utilities
```

**Test Coverage Requirements:**
1. Health endpoints return correct status
2. Resource CRUD operations work correctly
3. File upload/download/delete cycle works
4. Pagination returns correct results
5. Error cases return appropriate responses
6. Database persistence verified
7. MinIO persistence verified

**Acceptance Criteria:**
- [ ] All tests pass
- [ ] Tests can run against local or containerized services
- [ ] Test cleanup doesn't affect other data
- [ ] Tests complete in < 60 seconds

**Blockers/Dependencies:**
- Requires Phase 3 complete

---

#### Bundle 4.2: Performance Validation (Estimated: 2-3 hours)

**Validation Tasks:**
1. Container startup time < 30 seconds
2. Support 100 concurrent connections
3. Memory footprint < 1GB under load

**Tools to Use:**
- `docker stats` for memory monitoring
- `ab` or `autocannon` for load testing

**Performance Test Script:**
```bash
#!/bin/bash
# Start container, time until healthy
# Run concurrent request test
# Capture memory usage
# Report pass/fail
```

**Acceptance Criteria:**
- [ ] Startup < 30 seconds measured
- [ ] 100 concurrent requests handled
- [ ] Memory stays under 1GB during load test
- [ ] No request failures under load

**Blockers/Dependencies:**
- Requires Bundle 4.1 (tests passing)

---

#### Bundle 4.3: Data Persistence Validation (Estimated: 1-2 hours)

**Test Scenarios:**
1. Create data, restart container, verify data exists
2. Upload file, restart container, download same file
3. Run migrations, restart, verify no duplicate migration errors
4. Fill database to reasonable size, verify performance

**Acceptance Criteria:**
- [ ] All data survives restart
- [ ] No data corruption observed
- [ ] Container starts correctly with existing data volume

**Blockers/Dependencies:**
- Requires Bundle 4.1 (tests passing)
- Can run in parallel with Bundle 4.2

---

### 4.4 Phase 4 Success Criteria

| Criterion | Validation Method |
|-----------|-------------------|
| All integration tests pass | `npm test` exits 0 |
| Startup time < 30s | Timed measurement |
| Handles 100 concurrent | Load test |
| Memory < 1GB | `docker stats` |
| Data persists | Restart test |

---

## Phase 5: Documentation and Deployment

### 5.1 Objective
Create comprehensive documentation and deployment configurations for end users.

### 5.2 Prerequisites
- Phase 4 complete (all tests passing)

### 5.3 Bundle Breakdown

#### Bundle 5.1: User Documentation (Estimated: 2-3 hours)

**Files to Create:**
- `/README.md` - Complete user guide
- `/docs/API.md` - API reference (optional, can be in README)

**README Contents:**
1. Project overview and architecture
2. Quick start guide
3. Environment variable reference
4. Docker commands (build, run, logs)
5. Development workflow
6. Troubleshooting common issues
7. Known limitations

**Acceptance Criteria:**
- [ ] New user can start container in < 5 minutes following docs
- [ ] All environment variables documented
- [ ] Troubleshooting covers common issues

**Blockers/Dependencies:**
- Requires Phase 4 complete

---

#### Bundle 5.2: Docker Compose Files (Estimated: 1-2 hours)

**Files to Create:**
- `/docker/docker-compose.yml` - Production-like configuration
- `/docker/docker-compose.dev.yml` - Development overrides

**Production Compose:**
```yaml
version: '3.8'
services:
  app:
    build:
      context: ..
      dockerfile: docker/Dockerfile
    ports:
      - "3000:3000"
    volumes:
      - app_data:/data
    environment:
      - POSTGRES_USER
      - POSTGRES_PASSWORD
      - MINIO_ROOT_USER
      - MINIO_ROOT_PASSWORD
    restart: unless-stopped

volumes:
  app_data:
```

**Development Compose:**
```yaml
version: '3.8'
services:
  app:
    ports:
      - "3000:3000"
      - "9001:9001"  # MinIO console
    volumes:
      - ../app:/app:ro  # Mount source for hot reload
    environment:
      - NODE_ENV=development
```

**Acceptance Criteria:**
- [ ] `docker compose up` works with .env file
- [ ] Development mode enables source mounting
- [ ] Logs accessible via `docker compose logs`

**Blockers/Dependencies:**
- Requires Bundle 5.1 (documentation in progress)

---

#### Bundle 5.3: Final Validation (Estimated: 1-2 hours)

**Validation Checklist:**
- [ ] Fresh clone, build, and run works
- [ ] All success criteria from PRD verified
- [ ] No hardcoded credentials in image
- [ ] Container runs as non-root
- [ ] Documentation accurate and complete

**Acceptance Criteria:**
- [ ] External user can deploy following only the documentation
- [ ] All PRD success criteria checked off

**Blockers/Dependencies:**
- Requires Bundle 5.1 and 5.2 complete

---

### 5.4 Phase 5 Success Criteria

| Criterion | Validation Method |
|-----------|-------------------|
| Documentation complete | Review checklist |
| Docker Compose works | Fresh deploy test |
| PRD criteria met | Checklist verification |
| Ready for handoff | External review |

---

## Critical Path Analysis

The critical path represents the longest sequence of dependent tasks. Any delay on this path delays the entire project.

```
CRITICAL PATH (shaded items):
================================================================

Phase 1     Phase 2          Phase 3           Phase 4        Phase 5
[Planning]-->[Dockerfile]---->[Project Setup]-->[Tests]------->[Docs]
            [CRITICAL]        [CRITICAL]        [CRITICAL]     [CRITICAL]
                |                  |                |
                v                  v                v
            [s6-overlay]------>[DB Layer]------>[Performance]
            [CRITICAL]        [CRITICAL]        [not critical]
                |                  |
                v                  v
            [PostgreSQL]------>[API Routes]
            [CRITICAL]        [CRITICAL]
                |                  |
                v                  v
            [MinIO]---------->[MinIO Client]
            [not critical]    [parallel]
```

**Critical Path Duration:** 8-10 days minimum

**Items NOT on Critical Path (can slip without affecting total):**
- MinIO configuration (can be completed after PostgreSQL)
- MinIO client integration (can be completed in parallel with DB work)
- Performance validation (can be compressed if needed)

**Critical Path Risk Points:**
1. s6-overlay configuration - most common stumbling block
2. PostgreSQL startup wait logic - timing issues common
3. Integration test failures - can reveal earlier issues

---

## Risk Assessment

### Risk Matrix

| ID | Risk | Likelihood | Impact | Severity | Mitigation |
|----|------|------------|--------|----------|------------|
| R1 | s6-overlay misconfiguration causes startup failures | High | High | **CRITICAL** | Follow reference implementations exactly; test incrementally |
| R2 | Service startup race conditions | Medium | High | **HIGH** | Implement robust wait-for-ready logic in application |
| R3 | Memory pressure with 3 services | Medium | Medium | **MEDIUM** | Set resource limits; monitor during testing |
| R4 | PostgreSQL Unix socket path issues | Medium | Medium | **MEDIUM** | Verify paths match between pg_hba.conf and application |
| R5 | Image size exceeds target | Low | Low | **LOW** | Use multi-stage builds; clean package caches |
| R6 | MinIO bucket creation race | Medium | Low | **LOW** | Retry logic in application; init script with retries |
| R7 | Log aggregation missing service output | Low | Medium | **LOW** | Test each service logs to stdout before integration |

### Detailed Risk Mitigation Strategies

#### R1: s6-overlay Misconfiguration (CRITICAL)

**Why this is critical:** s6-overlay v3 has a specific directory structure and file format. Mistakes result in silent failures or cryptic errors.

**Mitigation Steps:**
1. Start with a known-working s6-overlay v3 example
2. Add one service at a time, test after each
3. Check service type files contain exactly "longrun" or "oneshot" (no trailing newline issues)
4. Verify execlineb scripts are executable
5. Use `s6-rc -a list` to debug service states

**Fallback:** If s6-overlay proves too complex, supervisord is a simpler (if less elegant) alternative.

---

#### R2: Service Startup Race Conditions (HIGH)

**Why this is high risk:** PostgreSQL and MinIO take time to start. Application connecting before they're ready causes failures.

**Mitigation Steps:**
1. Implement retry loops in application code (already specified in Bundle 3.2/3.3)
2. s6-overlay dependencies ensure ordering, but not readiness
3. Health check waits for all services before reporting "healthy"
4. Set reasonable retry counts (10 retries, 1 second apart = 10 second window)

**Fallback:** Increase retry timeout; add sleep in init scripts (not ideal but works).

---

#### R3: Memory Pressure (MEDIUM)

**Why this matters:** Running 3 services in one container can hit memory limits.

**Mitigation Steps:**
1. Configure PostgreSQL with conservative memory settings:
   - `shared_buffers = 128MB`
   - `max_connections = 50`
2. Node.js: no special action (modern V8 handles memory well)
3. MinIO: minimal memory footprint for low-traffic use
4. Test with `docker stats` during load testing

**Fallback:** Reduce connection pool sizes; add container memory limit and document it.

---

#### R4: PostgreSQL Unix Socket Path Issues (MEDIUM)

**Why this matters:** Default socket paths differ between distros. Mismatch = connection failures.

**Mitigation Steps:**
1. Explicitly set `unix_socket_directories = '/var/run/postgresql'` in postgresql.conf
2. Use same path in application config
3. Create directory in Dockerfile, set permissions

**Fallback:** Use TCP localhost connection (slightly slower but more predictable).

---

### Risk Response Plan

If a risk materializes during development:

| Severity | Response Time | Escalation |
|----------|---------------|------------|
| CRITICAL | Same day | Block all other work; focus entire team |
| HIGH | 1 day | Adjust timeline; consider mitigation alternatives |
| MEDIUM | 2-3 days | Continue with mitigation plan; monitor closely |
| LOW | 1 week | Address in normal sprint; don't delay other work |

---

## Team Allocation Recommendations

### Option A: Single Full-Stack Developer

**Timeline:** 8-12 working days

| Week | Focus |
|------|-------|
| Days 1-2 | Phase 1 (Planning) + Phase 2 start (Dockerfile, s6) |
| Days 3-4 | Phase 2 (Complete services) |
| Days 5-6 | Phase 3 (Node.js application) |
| Days 7-8 | Phase 3 (Complete API) + Phase 4 start (Tests) |
| Days 9-10 | Phase 4 (Testing) + Phase 5 (Docs) |
| Days 11-12 | Buffer / Polish / Final validation |

**Pros:** Single point of accountability; no coordination overhead
**Cons:** No parallelization; single point of failure

---

### Option B: Two Developers (Recommended)

**Timeline:** 5-7 working days

| Day | Developer A (Infrastructure) | Developer B (Application) |
|-----|------------------------------|---------------------------|
| 1 | Phase 1 (Planning together) | Phase 1 (Planning together) |
| 2 | Dockerfile + s6-overlay | Node.js project setup |
| 3 | PostgreSQL service | Database layer |
| 4 | MinIO service | MinIO integration |
| 5 | Integration support | API endpoints |
| 6 | Testing infrastructure | Integration tests |
| 7 | Documentation | Documentation |

**Pros:** Faster delivery; specialization possible
**Cons:** Coordination needed; handoff points

**Critical Coordination Point:** End of Day 4, Dev A must have container running so Dev B can test integrations.

---

### Option C: Three Developers (Fast Track)

**Timeline:** 4-5 working days

| Role | Focus |
|------|-------|
| Infrastructure Lead | Docker, s6-overlay, service configuration |
| Backend Developer | Node.js application, API endpoints |
| QA/Integration | Testing, documentation, validation |

**Pros:** Fastest possible delivery
**Cons:** Maximum coordination overhead; may be overkill for this scope

---

### Recommended: Option B

For a project of this scope, two developers provides the best balance of speed and coordination overhead. The work naturally splits into "infrastructure" and "application" domains.

---

## Decision Log

Track key decisions made during development here:

| Date | Decision | Rationale | Decided By | Status |
|------|----------|-----------|------------|--------|
| 2026-01-16 | Use debian:bookworm-slim base | Smaller than Ubuntu, good PostgreSQL support | Coordinator | APPROVED |
| 2026-01-16 | Use s6-overlay v3 | Modern, actively maintained | Coordinator | APPROVED |
| 2026-01-16 | Use Fastify over Express | Better performance, built-in validation | Coordinator | APPROVED |
| 2026-01-16 | Use pg library directly | Simpler than ORM for this scope | Coordinator | APPROVED |
| 2026-01-16 | Unix socket for PostgreSQL | Better performance, simpler security | Coordinator | APPROVED |

---

## Appendices

### Appendix A: Environment Variable Quick Reference

| Variable | Required | Default | Used By |
|----------|----------|---------|---------|
| `NODE_ENV` | No | development | Node.js |
| `PORT` | No | 3000 | Node.js |
| `POSTGRES_USER` | Yes | - | PostgreSQL, Node.js |
| `POSTGRES_PASSWORD` | Yes | - | PostgreSQL, Node.js |
| `POSTGRES_DB` | No | app | PostgreSQL, Node.js |
| `MINIO_ROOT_USER` | Yes | - | MinIO, Node.js |
| `MINIO_ROOT_PASSWORD` | Yes | - | MinIO, Node.js |
| `MINIO_BUCKET` | No | uploads | MinIO init, Node.js |

### Appendix B: Port Reference

| Port | Service | Internal | Exposed |
|------|---------|----------|---------|
| 3000 | Node.js | Yes | Yes |
| 5432 | PostgreSQL | Yes | No |
| 9000 | MinIO API | Yes | No |
| 9001 | MinIO Console | Yes | Optional |

### Appendix C: Volume Paths

| Path | Purpose | Owner |
|------|---------|-------|
| `/data` | Root data directory | root |
| `/data/pg` | PostgreSQL data | postgres |
| `/data/minio` | MinIO storage | appuser |
| `/app` | Application code | appuser |

### Appendix D: Reference Resources

- s6-overlay documentation: https://github.com/just-containers/s6-overlay
- PostgreSQL Docker best practices: https://hub.docker.com/_/postgres
- MinIO Docker documentation: https://min.io/docs/minio/container/index.html
- Fastify documentation: https://fastify.dev/docs/latest/

---

## Document Control

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-01-16 | Senior Project Coordinator | Initial comprehensive plan |

---

**Next Steps:**
1. Review this document with stakeholder
2. Assign developers per Option B (recommended)
3. Begin Phase 2 implementation
4. Create phase2-docker.md with detailed implementation notes as work progresses
