# Product Requirements Document (PRD)
## Node.js Web Application with PostgreSQL & MinIO in Single Docker Container

---

## 1. Overview

### 1.1 Purpose
This document defines the requirements for a self-contained Node.js web application that bundles PostgreSQL database and MinIO object storage within a single Docker container for simplified deployment and development.

### 1.2 Goals
- Provide a portable, single-container deployment solution
- Minimize operational complexity for small-scale deployments
- Enable rapid local development and testing
- Support file/blob storage alongside relational data

### 1.3 Non-Goals
- High-availability or clustered deployments
- Production-scale horizontal scaling
- Multi-tenant isolation

---

## 2. Architecture

### 2.1 Container Composition
```
┌─────────────────────────────────────────────────────┐
│                 Single Docker Container              │
│  ┌─────────────────────────────────────────────┐    │
│  │              Supervisor (s6/runit)           │    │
│  └─────────────────────────────────────────────┘    │
│         │              │              │              │
│         ▼              ▼              ▼              │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐       │
│  │  Node.js  │  │ PostgreSQL│  │   MinIO   │       │
│  │  Web App  │  │    DB     │  │  Storage  │       │
│  │  :3000    │  │  :5432    │  │  :9000    │       │
│  └───────────┘  └───────────┘  └───────────┘       │
│         │              │              │              │
│         └──────────────┴──────────────┘              │
│                        │                             │
│              ┌─────────────────┐                    │
│              │  Shared Volume  │                    │
│              │   /data         │                    │
│              └─────────────────┘                    │
└─────────────────────────────────────────────────────┘
```

### 2.2 Component Details

| Component   | Version    | Internal Port | Purpose                    |
|-------------|------------|---------------|----------------------------|
| Node.js     | 20 LTS     | 3000          | Web application runtime    |
| PostgreSQL  | 16         | 5432          | Relational database        |
| MinIO       | Latest     | 9000/9001     | S3-compatible blob storage |
| Supervisor  | s6-overlay | -             | Process management         |

---

## 3. Functional Requirements

### 3.1 Web Application (Node.js)

| ID     | Requirement                                                      | Priority |
|--------|------------------------------------------------------------------|----------|
| WEB-01 | Express.js or Fastify-based HTTP server                          | Must     |
| WEB-02 | RESTful API endpoints for CRUD operations                        | Must     |
| WEB-03 | Database connection pooling via `pg` or Prisma                   | Must     |
| WEB-04 | MinIO client integration for file uploads/downloads              | Must     |
| WEB-05 | Health check endpoint at `/health`                               | Must     |
| WEB-06 | Environment-based configuration                                  | Must     |
| WEB-07 | Graceful shutdown handling                                       | Should   |
| WEB-08 | Request logging middleware                                       | Should   |

### 3.2 Database (PostgreSQL)

| ID     | Requirement                                                      | Priority |
|--------|------------------------------------------------------------------|----------|
| DB-01  | Automatic initialization on first run                            | Must     |
| DB-02  | Schema migrations support                                        | Must     |
| DB-03  | Data persistence via Docker volume                               | Must     |
| DB-04  | Connection via Unix socket (internal) for performance            | Should   |
| DB-05  | Configurable credentials via environment variables               | Must     |

### 3.3 Blob Storage (MinIO)

| ID     | Requirement                                                      | Priority |
|--------|------------------------------------------------------------------|----------|
| BLOB-01| S3-compatible API for file operations                            | Must     |
| BLOB-02| Automatic bucket creation on startup                             | Must     |
| BLOB-03| Data persistence via Docker volume                               | Must     |
| BLOB-04| Configurable access/secret keys via environment variables        | Must     |
| BLOB-05| Optional MinIO Console access on port 9001                       | Could    |

### 3.4 Process Management

| ID     | Requirement                                                      | Priority |
|--------|------------------------------------------------------------------|----------|
| PM-01  | All services start automatically on container launch             | Must     |
| PM-02  | Service dependency ordering (DB → MinIO → App)                   | Must     |
| PM-03  | Automatic service restart on failure                             | Must     |
| PM-04  | Container stops if critical service fails permanently            | Should   |
| PM-05  | Log aggregation to stdout/stderr                                 | Must     |

---

## 4. Non-Functional Requirements

### 4.1 Performance

| ID      | Requirement                                                     |
|---------|-----------------------------------------------------------------|
| PERF-01 | Container startup time < 30 seconds                             |
| PERF-02 | Support 100 concurrent connections minimum                      |
| PERF-03 | Memory footprint < 1GB under normal load                        |

### 4.2 Security

| ID     | Requirement                                                      |
|--------|------------------------------------------------------------------|
| SEC-01 | No default/hardcoded credentials in image                        |
| SEC-02 | Non-root user for application process                            |
| SEC-03 | Internal services not exposed unless explicitly mapped           |
| SEC-04 | Secrets passed via environment variables or Docker secrets       |

### 4.3 Reliability

| ID     | Requirement                                                      |
|--------|------------------------------------------------------------------|
| REL-01 | Data survives container restarts (volume persistence)            |
| REL-02 | Graceful handling of SIGTERM for clean shutdown                  |
| REL-03 | Database connection retry logic on startup                       |

---

## 5. Configuration

### 5.1 Environment Variables

| Variable              | Description                    | Default          | Required |
|-----------------------|--------------------------------|------------------|----------|
| `NODE_ENV`            | Application environment        | `development`    | No       |
| `PORT`                | Web server port                | `3000`           | No       |
| `POSTGRES_USER`       | Database username              | -                | Yes      |
| `POSTGRES_PASSWORD`   | Database password              | -                | Yes      |
| `POSTGRES_DB`         | Database name                  | `app`            | No       |
| `MINIO_ROOT_USER`     | MinIO access key               | -                | Yes      |
| `MINIO_ROOT_PASSWORD` | MinIO secret key               | -                | Yes      |
| `MINIO_BUCKET`        | Default bucket name            | `uploads`        | No       |

### 5.2 Exposed Ports

| Port | Service         | Exposure      |
|------|-----------------|---------------|
| 3000 | Node.js App     | Required      |
| 9001 | MinIO Console   | Optional      |

### 5.3 Volumes

| Path          | Purpose                              |
|---------------|--------------------------------------|
| `/data/pg`    | PostgreSQL data directory            |
| `/data/minio` | MinIO storage directory              |
| `/app`        | Application source (dev mount)       |

---

## 6. API Specification

### 6.1 Health & Status

```
GET /health
Response: { "status": "ok", "services": { "db": "up", "storage": "up" } }

GET /ready
Response: { "ready": true } (returns 503 if not ready)
```

### 6.2 File Operations

```
POST   /api/files          - Upload file (multipart/form-data)
GET    /api/files/:id      - Download file
DELETE /api/files/:id      - Delete file
GET    /api/files          - List files (paginated)
```

### 6.3 Data Operations

```
POST   /api/resources      - Create resource
GET    /api/resources/:id  - Get resource
PUT    /api/resources/:id  - Update resource
DELETE /api/resources/:id  - Delete resource
GET    /api/resources      - List resources (paginated)
```

---

## 7. Docker Specification

### 7.1 Base Image
```
debian:bookworm-slim or ubuntu:24.04
```

### 7.2 Build Stages
1. **Base** - OS dependencies and process supervisor
2. **Database** - PostgreSQL installation and configuration
3. **Storage** - MinIO binary installation
4. **App** - Node.js runtime and application code
5. **Final** - Combined runtime image

### 7.3 Expected Image Size
Target: < 500MB compressed

### 7.4 Example Run Command
```bash
docker run -d \
  --name myapp \
  -p 3000:3000 \
  -p 9001:9001 \
  -v myapp_data:/data \
  -e POSTGRES_USER=admin \
  -e POSTGRES_PASSWORD=secretpass \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=miniosecret \
  myapp:latest
```

---

## 8. Development Workflow

### 8.1 Local Development
- Mount source code as volume for hot-reload
- Use `docker-compose.dev.yml` for development overrides
- Expose all ports for debugging

### 8.2 Testing
- Integration tests run against containerized services
- Health check verification in CI pipeline
- Volume persistence tests

---

## 9. Limitations & Trade-offs

| Limitation                          | Rationale                                      |
|-------------------------------------|------------------------------------------------|
| Single container = single point of failure | Acceptable for dev/small deployments      |
| No horizontal scaling               | Use orchestration for production scaling       |
| Shared resources                    | Memory/CPU shared between all services         |
| Backup complexity                   | Requires coordinated backup of multiple stores |

---

## 10. Success Criteria

- [ ] Container builds successfully in < 5 minutes
- [ ] All services start and pass health checks
- [ ] Data persists across container restarts
- [ ] File upload/download works end-to-end
- [ ] Database CRUD operations work correctly
- [ ] Container runs with provided environment variables only

---

## 11. Future Considerations

- Add Redis for caching/sessions
- Support for database backups to MinIO
- Prometheus metrics endpoint
- OpenTelemetry tracing integration
- Multi-architecture builds (amd64/arm64)

---

## Document History

| Version | Date       | Author | Changes         |
|---------|------------|--------|-----------------|
| 1.0     | 2026-01-16 | -      | Initial draft   |
