# Phase 2: Docker Infrastructure

**Status:** PENDING (awaiting Phase 1 completion)
**Dependencies:** Phase 1 architecture decisions

---

## Bundle 2.1: Base Dockerfile

| Task | Status | Assignee | Notes |
|------|--------|----------|-------|
| 2.1.1 Select base image | PENDING | - | debian:bookworm-slim vs ubuntu:24.04 |
| 2.1.2 Install system dependencies | PENDING | - | |
| 2.1.3 Configure s6-overlay | PENDING | - | |
| 2.1.4 Set up non-root user | PENDING | - | |

### Implementation Notes
_To be filled by implementing agent_

---

## Bundle 2.2: s6-overlay Setup

| Task | Status | Assignee | Notes |
|------|--------|----------|-------|
| 2.2.1 Download and install s6-overlay | PENDING | - | |
| 2.2.2 Create service directories | PENDING | - | |
| 2.2.3 Configure init scripts | PENDING | - | |
| 2.2.4 Set up logging | PENDING | - | |

### Implementation Notes
_To be filled by implementing agent_

---

## Bundle 2.3: PostgreSQL Service

| Task | Status | Assignee | Notes |
|------|--------|----------|-------|
| 2.3.1 Install PostgreSQL 16 | PENDING | - | |
| 2.3.2 Create s6 run script | PENDING | - | |
| 2.3.3 Configure data directory | PENDING | - | |
| 2.3.4 Set up initialization script | PENDING | - | |
| 2.3.5 Configure health check | PENDING | - | |

### Implementation Notes
_To be filled by implementing agent_

---

## Bundle 2.4: MinIO Service

| Task | Status | Assignee | Notes |
|------|--------|----------|-------|
| 2.4.1 Download MinIO binary | PENDING | - | |
| 2.4.2 Create s6 run script | PENDING | - | |
| 2.4.3 Configure storage directory | PENDING | - | |
| 2.4.4 Set up bucket initialization | PENDING | - | |
| 2.4.5 Configure health check | PENDING | - | |

### Implementation Notes
_To be filled by implementing agent_

---

## Files to Create

```
docker/
├── Dockerfile
├── s6-overlay/
│   └── s6-rc.d/
│       ├── init-db/
│       │   ├── type
│       │   ├── up
│       │   └── dependencies.d/
│       ├── postgres/
│       │   ├── type
│       │   ├── run
│       │   └── dependencies.d/
│       ├── minio/
│       │   ├── type
│       │   ├── run
│       │   └── dependencies.d/
│       └── app/
│           ├── type
│           ├── run
│           └── dependencies.d/
└── scripts/
    ├── init-postgres.sh
    ├── init-minio.sh
    └── healthcheck.sh
```

---

## Success Criteria

- [ ] Dockerfile builds without errors
- [ ] All three services start in correct order
- [ ] Services restart automatically on failure
- [ ] Data directories persist via volumes
- [ ] Health checks pass for all services

---

## Issues Log

| ID | Description | Severity | Status | Resolution |
|----|-------------|----------|--------|------------|
| - | None yet | - | - | - |
