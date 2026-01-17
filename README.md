# Node.js + PostgreSQL + MinIO Docker Container

A self-contained Docker container that bundles a Node.js (Fastify) API server, PostgreSQL 16 database, and MinIO object storage under s6-overlay process supervision. Designed for simplified deployment, rapid development, and small-scale production use.

## Table of Contents

- [Features](#features)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [API Documentation](#api-documentation)
- [Architecture](#architecture)
- [Development vs Production](#development-vs-production)
- [Troubleshooting](#troubleshooting)
- [File Structure](#file-structure)
- [Contributing](#contributing)

---

## Features

- **Single Container Deployment** - All services bundled in one container for easy deployment
- **Node.js 20 LTS** - Fastify-based REST API with TypeScript
- **PostgreSQL 16** - Relational database with Unix socket communication for performance
- **MinIO** - S3-compatible object storage for file uploads
- **s6-overlay** - Process supervision with proper dependency ordering and graceful shutdown
- **Health Checks** - Built-in health and readiness endpoints
- **Migrations** - Kysely-based database migrations
- **Type Safety** - Full TypeScript support with TypeBox schema validation
- **Multi-architecture** - Supports both amd64 and arm64 architectures

---

## Prerequisites

- **Docker** 20.10 or later
- **Docker Compose** v2.0 or later (optional, for compose-based deployment)
- **4GB RAM minimum** (recommended for all services)
- **Disk space**: ~500MB for image, plus storage for data

---

## Quick Start

### Option 1: Docker Run (Simplest)

```bash
# Build the image
docker build -t nodejs-postgres-minio:latest .

# Run the container
docker run -d \
  --name myapp \
  -p 3000:3000 \
  -p 9001:9001 \
  -v myapp_data:/data \
  -e POSTGRES_USER=appuser \
  -e POSTGRES_PASSWORD=secretpassword \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=miniosecret \
  nodejs-postgres-minio:latest

# Run database migrations
docker exec myapp node dist/db/migrations/migrator.js latest

# Verify the container is healthy
curl http://localhost:3000/health
```

### Option 2: Docker Compose (Recommended)

```bash
# Copy and configure environment
cp .env.example .env
# Edit .env with your credentials

# Start with docker-compose
docker compose up -d

# Run migrations
docker exec nodejs-postgres-minio node dist/db/migrations/migrator.js latest

# Check logs
docker compose logs -f
```

### Verify Installation

```bash
# Health check (should return status: ok)
curl -s http://localhost:3000/health | python3 -m json.tool

# List resources (should return empty array initially)
curl -s http://localhost:3000/api/resources | python3 -m json.tool

# Access MinIO Console (optional)
open http://localhost:9001
# Login with MINIO_ROOT_USER / MINIO_ROOT_PASSWORD
```

---

## Configuration

### Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| **Application** ||||
| `NODE_ENV` | Environment mode (`development`, `production`, `test`) | `development` | No |
| `PORT` | API server port | `3000` | No |
| `LOG_LEVEL` | Logging level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`) | `info` | No |
| **PostgreSQL** ||||
| `POSTGRES_USER` | Database username | - | **Yes** |
| `POSTGRES_PASSWORD` | Database password | - | **Yes** |
| `POSTGRES_DB` | Database name | `app` | No |
| `POSTGRES_HOST` | Database host (use socket path for internal) | `/var/run/postgresql` | No |
| `POSTGRES_PORT` | Database TCP port (when using host) | `5432` | No |
| **MinIO** ||||
| `MINIO_ROOT_USER` | MinIO access key (min 3 chars) | - | **Yes** |
| `MINIO_ROOT_PASSWORD` | MinIO secret key (min 8 chars) | - | **Yes** |
| `MINIO_ENDPOINT` | MinIO endpoint URL | `http://localhost:9000` | No |
| `MINIO_BUCKET` | Default bucket name | `uploads` | No |
| **Optional** ||||
| `CORS_ORIGIN` | CORS allowed origins | `*` | No |
| `MAX_FILE_SIZE` | Maximum file upload size in bytes | `52428800` (50MB) | No |

### Exposed Ports

| Port | Service | Description |
|------|---------|-------------|
| 3000 | Node.js API | Main application API (always exposed) |
| 9000 | MinIO API | S3-compatible API (optional, for external S3 clients) |
| 9001 | MinIO Console | Web-based storage management UI (optional) |

### Volumes

| Path | Purpose |
|------|---------|
| `/data` | Persistent storage root |
| `/data/pg` | PostgreSQL data directory |
| `/data/minio` | MinIO storage directory |

---

## API Documentation

### Health Endpoints

#### GET /health
Returns the overall health status of all services.

```bash
curl http://localhost:3000/health
```

**Response (200 OK):**
```json
{
  "status": "ok",
  "timestamp": "2026-01-17T10:30:00.000Z",
  "uptime": 3600,
  "services": {
    "database": "up",
    "storage": "up"
  },
  "version": "1.0.0"
}
```

#### GET /ready
Readiness probe for container orchestration.

```bash
curl http://localhost:3000/ready
```

**Response (200 OK):**
```json
{
  "ready": true
}
```

---

### Resources API

Generic CRUD operations for storing structured data.

#### List Resources
```bash
# Basic list
curl http://localhost:3000/api/resources

# With pagination
curl "http://localhost:3000/api/resources?page=1&limit=20"

# With sorting
curl "http://localhost:3000/api/resources?sort=created_at&order=desc"
```

**Response:**
```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "type": "document",
      "name": "My Document",
      "description": "A sample document",
      "data": {},
      "status": "active",
      "created_at": "2026-01-17T10:00:00.000Z",
      "updated_at": "2026-01-17T10:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

#### Create Resource
```bash
curl -X POST http://localhost:3000/api/resources \
  -H "Content-Type: application/json" \
  -d '{
    "type": "document",
    "name": "My Document",
    "description": "A sample document",
    "data": {"key": "value"}
  }'
```

**Response (201 Created):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "type": "document",
  "name": "My Document",
  "description": "A sample document",
  "data": {"key": "value"},
  "status": "active",
  "created_at": "2026-01-17T10:00:00.000Z",
  "updated_at": "2026-01-17T10:00:00.000Z"
}
```

#### Get Resource
```bash
curl http://localhost:3000/api/resources/550e8400-e29b-41d4-a716-446655440000
```

#### Update Resource
```bash
curl -X PUT http://localhost:3000/api/resources/550e8400-e29b-41d4-a716-446655440000 \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Updated Document",
    "status": "archived"
  }'
```

#### Delete Resource
```bash
curl -X DELETE http://localhost:3000/api/resources/550e8400-e29b-41d4-a716-446655440000
```

#### Bulk Delete Resources
```bash
curl -X POST http://localhost:3000/api/resources/bulk-delete \
  -H "Content-Type: application/json" \
  -d '{
    "ids": [
      "550e8400-e29b-41d4-a716-446655440000",
      "550e8400-e29b-41d4-a716-446655440001"
    ]
  }'
```

---

### Files API

File upload and management with MinIO storage.

#### List Files
```bash
curl http://localhost:3000/api/files

# With pagination
curl "http://localhost:3000/api/files?page=1&limit=20"
```

**Response:**
```json
{
  "data": [
    {
      "id": "660e8400-e29b-41d4-a716-446655440000",
      "original_name": "document.pdf",
      "storage_key": "2026/01/17/abc123_document.pdf",
      "mime_type": "application/pdf",
      "size_bytes": 1048576,
      "bucket": "uploads",
      "created_at": "2026-01-17T10:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

#### Upload File
```bash
curl -X POST http://localhost:3000/api/files \
  -F "file=@/path/to/document.pdf"
```

**Response (201 Created):**
```json
{
  "id": "660e8400-e29b-41d4-a716-446655440000",
  "original_name": "document.pdf",
  "storage_key": "2026/01/17/abc123_document.pdf",
  "mime_type": "application/pdf",
  "size_bytes": 1048576,
  "bucket": "uploads",
  "created_at": "2026-01-17T10:00:00.000Z"
}
```

#### Download File
```bash
curl -O http://localhost:3000/api/files/660e8400-e29b-41d4-a716-446655440000
```

#### Get File Metadata
```bash
curl http://localhost:3000/api/files/660e8400-e29b-41d4-a716-446655440000/meta
```

#### Delete File
```bash
curl -X DELETE http://localhost:3000/api/files/660e8400-e29b-41d4-a716-446655440000
```

#### Get Presigned URL
Generate a temporary URL for direct file access.

```bash
curl http://localhost:3000/api/files/660e8400-e29b-41d4-a716-446655440000/presigned
```

**Response:**
```json
{
  "url": "http://localhost:9000/uploads/2026/01/17/abc123_document.pdf?X-Amz-...",
  "expires_in": 3600
}
```

---

## Architecture

### Service Diagram

```
Container (s6-overlay)
+----------------------------------------------------------+
|                                                          |
|  +------------+    +-------------+    +-------------+    |
|  | init-data  |    |  postgres   |    |    minio    |    |
|  | (oneshot)  |    |  (longrun)  |    |  (longrun)  |    |
|  +-----+------+    +------+------+    +------+------+    |
|        |                  |                  |           |
|        v                  v                  v           |
|  +------------+    +-------------+    +-------------+    |
|  |            |    |postgres-init|    | minio-init  |    |
|  |            |    |  (oneshot)  |    |  (oneshot)  |    |
|  +------------+    +------+------+    +------+------+    |
|                           |                  |           |
|                           +--------+---------+           |
|                                    |                     |
|                                    v                     |
|                           +----------------+             |
|                           |    nodejs      |             |
|                           |   (longrun)    |             |
|                           |   Port: 3000   |             |
|                           +----------------+             |
|                                                          |
+----------------------------------------------------------+
         |              |              |
         v              v              v
     Port 3000      Port 9000      Port 9001
     (API)          (MinIO API)    (MinIO Console)
```

### Service Startup Order

1. **init-data** (oneshot) - Creates required directories with correct permissions
2. **postgres** (longrun) - Starts PostgreSQL server
3. **minio** (longrun) - Starts MinIO server
4. **postgres-init** (oneshot) - Initializes database, creates user/database
5. **minio-init** (oneshot) - Creates default bucket
6. **nodejs** (longrun) - Starts the Node.js API server

### Technology Stack

| Component | Technology | Version |
|-----------|------------|---------|
| Runtime | Node.js | 20 LTS |
| Web Framework | Fastify | 5.2.x |
| Database | PostgreSQL | 16 |
| Object Storage | MinIO | Latest |
| Process Supervisor | s6-overlay | 3.2.0.2 |
| Query Builder | Kysely | 0.27.x |
| S3 Client | AWS SDK v3 | 3.712.x |
| Validation | TypeBox | 0.34.x |
| Base Image | Debian Bookworm Slim | - |

### Internal Communication

- **Node.js to PostgreSQL**: Unix socket (`/var/run/postgresql`)
- **Node.js to MinIO**: HTTP (`http://localhost:9000`)

---

## Development vs Production

### Development Mode

Use `docker-compose.dev.yml` for local development:

```bash
docker compose -f docker-compose.dev.yml up -d
```

**Development differences:**
- `NODE_ENV=development` - Enables detailed logging and error messages
- `LOG_LEVEL=debug` - Verbose logging output
- Port 9000 exposed - Direct MinIO API access for debugging
- Local data directory mounted (`./data:/data`)
- Pretty-printed logs in console

### Production Mode

Use the standard `docker-compose.yml`:

```bash
docker compose up -d
```

**Production configuration:**
- `NODE_ENV=production` - Optimized for performance
- `LOG_LEVEL=info` - Standard logging
- Named Docker volume for data persistence
- Health checks enabled with 30s interval
- Automatic restart (`unless-stopped`)
- Error messages sanitized (no stack traces)

### Environment Files

```bash
# Copy the example file
cp .env.example .env

# Edit with secure credentials
vim .env

# Never commit .env to version control!
```

---

## Troubleshooting

### Container Won't Start

**Check container logs:**
```bash
docker logs myapp
```

**Common issues:**

1. **Missing environment variables**
   ```
   Error: Invalid environment configuration: POSTGRES_PASSWORD is required
   ```
   Solution: Ensure all required environment variables are set.

2. **Port already in use**
   ```
   Error: bind: address already in use
   ```
   Solution: Stop other services using ports 3000, 9000, or 9001.

3. **Insufficient permissions**
   ```
   Error: Permission denied on /data/pg
   ```
   Solution: Ensure the volume has correct permissions or remove and recreate it.

### Database Connection Issues

**Check PostgreSQL is running:**
```bash
docker exec myapp pg_isready -h /var/run/postgresql
```

**View PostgreSQL logs:**
```bash
docker exec myapp cat /var/log/s6-overlay/current
```

**Reset database:**
```bash
docker stop myapp
docker rm myapp
docker volume rm myapp_data
# Restart container
```

### MinIO Issues

**Check MinIO health:**
```bash
curl http://localhost:9000/minio/health/live
```

**Access MinIO Console:**
Navigate to `http://localhost:9001` and login with `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD`.

**Check bucket exists:**
```bash
docker exec myapp mc alias set local http://localhost:9000 minioadmin minioadmin
docker exec myapp mc ls local/
```

### API Issues

**Health check failing:**
```bash
# Check detailed health status
curl -s http://localhost:3000/health | python3 -m json.tool

# Check if services are reporting issues
docker exec myapp curl -s http://localhost:3000/health
```

**Test database connectivity:**
```bash
docker exec myapp node -e "
  const { Pool } = require('pg');
  const pool = new Pool({ host: '/var/run/postgresql', database: 'app' });
  pool.query('SELECT NOW()').then(r => console.log('DB OK:', r.rows[0])).catch(console.error);
"
```

### Migration Issues

**Run migrations manually:**
```bash
docker exec myapp node dist/db/migrations/migrator.js latest
```

**Check migration status:**
```bash
docker exec myapp node dist/db/migrations/migrator.js status
```

**Rollback last migration:**
```bash
docker exec myapp node dist/db/migrations/migrator.js down
```

### Shell Access

**Enter container shell:**
```bash
docker exec -it myapp sh
```

**Run as specific user:**
```bash
# As appuser (runs Node.js)
docker exec -u appuser -it myapp sh

# As postgres
docker exec -u postgres -it myapp sh
```

---

## File Structure

```
260116Docker/
├── Dockerfile                 # Multi-stage Docker build
├── docker-compose.yml         # Production compose configuration
├── docker-compose.dev.yml     # Development compose configuration
├── .env.example               # Environment variable template
├── .dockerignore              # Docker build exclusions
├── .gitignore                 # Git exclusions
├── package.json               # Node.js dependencies
├── tsconfig.json              # TypeScript configuration
├── vitest.config.ts           # Test configuration
│
├── docker/                    # Docker build assets
│   ├── s6-rc.d/               # s6-overlay service definitions
│   │   ├── init-data/         # Directory initialization
│   │   ├── postgres/          # PostgreSQL service
│   │   ├── postgres-init/     # Database initialization
│   │   ├── minio/             # MinIO service
│   │   ├── minio-init/        # Bucket initialization
│   │   ├── nodejs/            # Node.js application
│   │   └── user/              # Service bundle definition
│   ├── scripts/               # Runtime scripts
│   │   ├── healthcheck.sh     # Container health check
│   │   ├── postgres-init.sh   # Database setup script
│   │   ├── minio-init.sh      # Bucket setup script
│   │   ├── wait-for-postgres.sh
│   │   └── wait-for-minio.sh
│   └── config/                # Service configurations
│       ├── postgresql.conf    # PostgreSQL settings
│       └── pg_hba.conf        # PostgreSQL authentication
│
├── src/                       # Application source code
│   ├── index.ts               # Entry point
│   ├── app.ts                 # Fastify application factory
│   ├── config/                # Configuration management
│   │   ├── index.ts
│   │   ├── env.ts             # Environment validation
│   │   ├── database.ts
│   │   └── storage.ts
│   ├── db/                    # Database layer
│   │   ├── index.ts
│   │   ├── connection.ts      # Pool management
│   │   ├── types.ts           # Kysely type definitions
│   │   └── migrations/        # Database migrations
│   ├── storage/               # MinIO/S3 layer
│   │   ├── index.ts
│   │   ├── client.ts
│   │   └── operations.ts
│   ├── routes/                # API route handlers
│   │   ├── index.ts
│   │   ├── health.routes.ts
│   │   ├── files.routes.ts
│   │   └── resources.routes.ts
│   ├── schemas/               # TypeBox validation schemas
│   ├── services/              # Business logic
│   ├── plugins/               # Fastify plugins
│   ├── utils/                 # Utilities
│   └── types/                 # TypeScript definitions
│
├── tests/                     # Test files
│   └── integration/           # Integration tests
│
└── spec/                      # Documentation & planning
    ├── architecture-decisions.md
    └── ...
```

---

## Contributing

### Development Setup

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd 260116Docker
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start development container:**
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```

4. **Run migrations:**
   ```bash
   docker exec nodejs-postgres-minio-dev node dist/db/migrations/migrator.js latest
   ```

### Code Style

- TypeScript with strict mode enabled
- ESM modules
- Fastify plugin architecture
- Kysely for type-safe SQL queries

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage
```

### Building the Image

```bash
# Build for current architecture
docker build -t nodejs-postgres-minio:test .

# Build for multiple architectures
docker buildx build --platform linux/amd64,linux/arm64 -t nodejs-postgres-minio:latest .
```

### Pull Request Guidelines

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Make your changes with appropriate tests
4. Ensure all tests pass
5. Submit a pull request with a clear description

---

## License

[Add your license here]

---

## Acknowledgments

- [Fastify](https://fastify.dev/) - Fast and low overhead web framework
- [s6-overlay](https://github.com/just-containers/s6-overlay) - Container process supervision
- [Kysely](https://kysely.dev/) - Type-safe SQL query builder
- [MinIO](https://min.io/) - High performance object storage
