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
# Map Docker TARGETARCH to s6-overlay arch names (amd64->x86_64, arm64->aarch64)
RUN case "${TARGETARCH}" in \
      amd64) S6_ARCH="x86_64" ;; \
      arm64) S6_ARCH="aarch64" ;; \
      *) S6_ARCH="${TARGETARCH}" ;; \
    esac && \
    curl -fsSL "https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-noarch.tar.xz" -o /tmp/s6-overlay-noarch.tar.xz && \
    curl -fsSL "https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-${S6_ARCH}.tar.xz" -o /tmp/s6-overlay-arch.tar.xz && \
    tar -C / -Jxpf /tmp/s6-overlay-noarch.tar.xz && \
    tar -C / -Jxpf /tmp/s6-overlay-arch.tar.xz && \
    rm /tmp/s6-overlay-*.tar.xz

# Create app user (UID 1000 for compatibility)
RUN groupadd -g 1000 appgroup \
    && useradd -u 1000 -g appgroup -m -s /bin/bash appuser

# Create data directories
RUN mkdir -p /data/pg /data/minio /app /var/run/postgresql \
    && chown -R appuser:appgroup /data /app

# ==============================================================================
# Stage 2: PostgreSQL installation
# ==============================================================================
FROM base AS postgres-builder

# Add PostgreSQL APT repository for version 16
RUN apt-get update && apt-get install -y --no-install-recommends gnupg \
    && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor -o /usr/share/keyrings/postgresql-keyring.gpg \
    && echo "deb [signed-by=/usr/share/keyrings/postgresql-keyring.gpg] http://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
    && apt-get update && apt-get install -y --no-install-recommends \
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
RUN npm install

COPY tsconfig.json ./
COPY src/ ./src/

RUN npm run build

# ==============================================================================
# Stage 5: Production dependencies only
# ==============================================================================
FROM node:20.18-bookworm-slim AS production-deps

WORKDIR /build

COPY package*.json ./
RUN npm install --omit=dev

# ==============================================================================
# Stage 6: Final image
# ==============================================================================
FROM base AS final

# Install runtime dependencies needed for PostgreSQL and shell scripts
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash \
    libpq5 \
    libreadline8 \
    libssl3 \
    libxml2 \
    libicu72 \
    liblz4-1 \
    libzstd1 \
    locales \
    && rm -rf /var/lib/apt/lists/* \
    && localedef -i en_US -c -f UTF-8 -A /usr/share/locale/locale.alias en_US.UTF-8

ENV LANG=en_US.utf8

# Copy PostgreSQL from builder
COPY --from=postgres-builder /usr/lib/postgresql /usr/lib/postgresql
COPY --from=postgres-builder /usr/share/postgresql /usr/share/postgresql
RUN ln -s /usr/lib/postgresql/16/bin/* /usr/local/bin/ 2>/dev/null || true

# Create postgres user for PostgreSQL
RUN groupadd -g 999 postgres \
    && useradd -u 999 -g postgres -d /var/lib/postgresql -m -s /bin/bash postgres \
    && chown postgres:postgres /var/run/postgresql /data/pg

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
RUN chmod +x /usr/local/bin/*.sh 2>/dev/null || true \
    && find /etc/s6-overlay/s6-rc.d -name 'run' -exec chmod +x {} \; \
    && find /etc/s6-overlay/s6-rc.d -name 'finish' -exec chmod +x {} \; \
    && find /etc/s6-overlay/s6-rc.d -name 'up' -exec chmod +x {} \;

# Set permissions
RUN chown -R appuser:appgroup /app

# Environment defaults
ENV NODE_ENV=production
ENV S6_KEEP_ENV=1
ENV S6_BEHAVIOUR_IF_STAGE2_FAILS=2
ENV S6_CMD_WAIT_FOR_SERVICES_MAXTIME=60000
ENV S6_KILL_GRACETIME=5000

# Volumes
VOLUME ["/data"]

# Expose ports
EXPOSE 3000 9000 9001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=45s --retries=3 \
    CMD /usr/local/bin/healthcheck.sh

# s6-overlay entrypoint
ENTRYPOINT ["/init"]
