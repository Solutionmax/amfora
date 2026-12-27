# The storage server (Silo, the maintained fork of MinIO) and its client (mcli), unmodified, from the
# releases of the pgsty project. Licensing and source are in NOTICE. To move to a newer release: change
# the version and the four checksums, which are in *_checksums.txt of the two releases:
#   https://github.com/pgsty/silo/releases   https://github.com/pgsty/mc/releases
FROM --platform=$BUILDPLATFORM node:24-alpine AS storage-binaries
ARG TARGETARCH
ARG STORAGE_RELEASE=2026-12-16T00-00-00Z
ARG STORAGE_PACKAGE=20261216000000.0.0
ARG SILO_SHA256_AMD64=48145b42e519e1e0e60335e84780b490597825ca72c9ba324dc8e90cacbf61e5
ARG SILO_SHA256_ARM64=6625d50fe1468ecbf73a7fa3a9d0450962ae4f354eb99e31aeacc90b9e6446fb
ARG MCLI_SHA256_AMD64=9a083bb5a9bd1658b4640f8b4f030654b2eed5332478fca8a4ace08a62ede429
ARG MCLI_SHA256_ARM64=213bbae9f492a4987a788aa32ab2eb7f79856c5579569a5559a467920159b2ed
WORKDIR /storage
RUN set -eu; \
  case "$TARGETARCH" in \
    amd64) silo_sum="$SILO_SHA256_AMD64"; mcli_sum="$MCLI_SHA256_AMD64" ;; \
    arm64) silo_sum="$SILO_SHA256_ARM64"; mcli_sum="$MCLI_SHA256_ARM64" ;; \
    *) echo "No storage server for $TARGETARCH" >&2; exit 1 ;; \
  esac; \
  fetch() { \
    wget -q -O "$1.tar.gz" "https://github.com/pgsty/$2/releases/download/RELEASE.$STORAGE_RELEASE/$1_${STORAGE_PACKAGE}_linux_$TARGETARCH.tar.gz"; \
    echo "$3  $1.tar.gz" | sha256sum -c -; \
    mkdir "$1-files"; \
    tar -xzf "$1.tar.gz" -C "$1-files"; \
    install -m 755 "$1-files/$1" "/storage/$1"; \
    install -D -m 644 "$1-files/LICENSE" "/storage/licenses/$1/LICENSE"; \
    install -D -m 644 "$1-files/NOTICE" "/storage/licenses/$1/NOTICE"; \
  }; \
  fetch silo silo "$silo_sum"; \
  fetch mcli mc "$mcli_sum"

FROM node:24-alpine AS base

# Install system dependencies
RUN apk add --no-cache \
  gcompat \
  supervisor \
  curl \
  wget \
  openssl \
  su-exec

# Enable pnpm
RUN corepack enable pnpm

# Set working directory
WORKDIR /app

# === SERVER BUILD STAGE ===
FROM base AS server-deps
WORKDIR /app/server

# Copy server package files
COPY apps/server/package*.json ./
COPY apps/server/pnpm-lock.yaml ./

# Install server dependencies
RUN pnpm install --frozen-lockfile

FROM base AS server-builder
WORKDIR /app/server

# Copy server dependencies
COPY --from=server-deps /app/server/node_modules ./node_modules

# Copy server source code
COPY apps/server/ ./

# Generate Prisma client
RUN npx prisma generate

# Build server
RUN pnpm build

# === WEB BUILD STAGE ===
FROM base AS web-deps
WORKDIR /app/web

# Copy web package files
COPY apps/web/package.json apps/web/pnpm-lock.yaml ./

# Install web dependencies
RUN pnpm install --frozen-lockfile

FROM base AS web-builder
WORKDIR /app/web

# Copy web dependencies
COPY --from=web-deps /app/web/node_modules ./node_modules

# Copy web source code
COPY apps/web/ ./

# Set environment variables for build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Build web application
RUN pnpm run build

# === PRODUCTION STAGE ===
FROM base AS runner

# Set production environment
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV API_BASE_URL=http://127.0.0.1:3333

# Define build arguments for user/group configuration (defaults to current values)
ARG AMFORA_UID=1001
ARG AMFORA_GID=1001

# Create application user with configurable UID/GID
RUN addgroup --system --gid ${AMFORA_GID} nodejs
RUN adduser --system --uid ${AMFORA_UID} --ingroup nodejs amfora

# Install the storage server and its client
COPY --from=storage-binaries /storage/silo /storage/mcli /usr/local/bin/
COPY --from=storage-binaries /storage/licenses /usr/share/licenses
RUN silo --version && mcli --version

# Create application directories. The application belongs to root and is read only for the user
# that runs it: root starts these files again at the next start. Only the data directory, the
# home directory and the cache of the web server are the user's own.
RUN mkdir -p /app/amfora-app /app/web/.next/cache /home/amfora/.npm /home/amfora/.cache
RUN chown -R amfora:nodejs /app/web/.next/cache /home/amfora

# === Copy Server Files to /app/amfora-app (separate from /app/server for bind mounts) ===
WORKDIR /app/amfora-app

# Copy server production files
COPY --from=server-builder --chmod=u=rwX,go=rX /app/server/dist ./dist
COPY --from=server-builder --chmod=u=rwX,go=rX /app/server/node_modules ./node_modules
COPY --from=server-builder --chmod=u=rwX,go=rX /app/server/prisma ./prisma
COPY --from=server-builder --chmod=u=rwX,go=rX /app/server/package.json ./

# Copy password reset script and make it executable
COPY --from=server-builder --chmod=755 /app/server/reset-password.sh ./
COPY --from=server-builder --chmod=u=rwX,go=rX /app/server/src/scripts/ ./src/scripts/

# Copy seed file to the shared location for bind mounts
RUN mkdir -p /app/server/prisma
COPY --from=server-builder --chown=amfora:nodejs /app/server/prisma/seed.js /app/server/prisma/seed.js
COPY --from=server-builder --chown=amfora:nodejs /app/server/prisma/storage-schema.js /app/server/prisma/storage-schema.js

# === Copy Web Files ===
WORKDIR /app/web

# Copy web production files
COPY --from=web-builder --chmod=u=rwX,go=rX /app/web/public ./public
COPY --from=web-builder --chmod=u=rwX,go=rX /app/web/.next/standalone ./
COPY --from=web-builder --chmod=u=rwX,go=rX /app/web/.next/static ./.next/static

# === Setup Supervisor ===
WORKDIR /app

# Create supervisor configuration
RUN mkdir -p /etc/supervisor/conf.d

# Copy server start script and configuration files
COPY --chmod=755 infra/server-start.sh infra/start-minio.sh infra/minio-setup.sh infra/load-minio-credentials.sh /app/

# Copy supervisor configuration
COPY --chmod=644 infra/supervisord.conf /etc/supervisor/conf.d/supervisord.conf

# The licences of Amfora and of the programs that come with it
COPY --chmod=u=rwX,go=rX LICENSE NOTICE LICENSES/AGPL-3.0.txt /usr/share/licenses/amfora/

# Create main startup script
COPY <<EOF /app/start.sh
#!/bin/sh
set -e

echo "Starting Amfora Application..."
echo "Storage Mode: \${ENABLE_S3:-false}"
echo "Secure Site: \${SECURE_SITE:-from APP_URL}"
echo "Encryption: \${DISABLE_FILESYSTEM_ENCRYPTION:-true}"
echo "Database: SQLite"

# Set global environment variables
export DATABASE_URL="file:/app/server/prisma/amfora.db"
export NEXT_PUBLIC_DEFAULT_LANGUAGE=\${DEFAULT_LANGUAGE:-en-US}

# Ensure /app/server directory exists for bind mounts
mkdir -p /app/server/uploads /app/server/temp-uploads /app/server/prisma /app/server/minio-data

# Installations created before the rename carry the database under its old file name.
# Move it across once so that an upgrade keeps its data instead of seeding an empty app.
if [ ! -f /app/server/prisma/amfora.db ] && [ -f /app/server/prisma/palmr.db ]; then
    echo "   📦 Migrating database file to its new name..."
    mv /app/server/prisma/palmr.db /app/server/prisma/amfora.db
    [ -f /app/server/prisma/palmr.db-wal ] && mv /app/server/prisma/palmr.db-wal /app/server/prisma/amfora.db-wal
    [ -f /app/server/prisma/palmr.db-shm ] && mv /app/server/prisma/palmr.db-shm /app/server/prisma/amfora.db-shm
fi

# CRITICAL: Fix permissions BEFORE starting any services
# This runs on EVERY startup to handle updates and corrupted metadata
echo "🔐 Fixing permissions for internal storage..."

# USE ENVIRONMENT VARIABLES: Allow runtime UID/GID configuration
# Falls back to amfora user's UID/GID if not specified
TARGET_UID=\${AMFORA_UID:-\$(id -u amfora 2>/dev/null || echo "1001")}
TARGET_GID=\${AMFORA_GID:-\$(id -g amfora 2>/dev/null || echo "1001")}
echo "   Target user: amfora (UID:\$TARGET_UID, GID:\$TARGET_GID)"

# ALWAYS remove storage system metadata to prevent corruption issues
# This is safe - storage system recreates it automatically
# User data (files) are NOT in .minio.sys, they're safe
# Only here, once per start of the container: the storage account of Amfora is in there too, and
# minio-setup.sh makes that once per start. So the storage server can restart on its own.
STORAGE_DIR="\${MINIO_DATA_DIR:-/app/server/minio-data}"
rm -f /run/amfora-storage-ready
if [ -d "\$STORAGE_DIR/.minio.sys" ]; then
    echo "   🧹 Cleaning storage system metadata (safe, auto-regenerated)..."
    rm -rf "\$STORAGE_DIR/.minio.sys" 2>/dev/null || true
fi

# SMART CHOWN: Only run expensive recursive chown when UID/GID changed
# This dramatically speeds up subsequent starts
UIDGID_MARKER="/app/server/.amfora-uidgid"
CURRENT_OWNER="\$TARGET_UID:\$TARGET_GID"
NEEDS_CHOWN=false

if [ -f "\$UIDGID_MARKER" ]; then
    STORED_OWNER=\$(cat "\$UIDGID_MARKER" 2>/dev/null || echo "")
    if [ "\$STORED_OWNER" != "\$CURRENT_OWNER" ]; then
        echo "   📝 UID/GID changed (\$STORED_OWNER → \$CURRENT_OWNER)"
        NEEDS_CHOWN=true
    else
        echo "   ✓ UID/GID unchanged (\$CURRENT_OWNER), skipping chown"
    fi
else
    echo "   📝 First run or marker missing, will set ownership"
    NEEDS_CHOWN=true
fi

if [ "\$NEEDS_CHOWN" = "true" ]; then
    echo "   🔧 Setting ownership (this may take a moment on first run)..."
    
    # Only chown the directories that need it
    # -h: a link in the data directory is never followed out of it.
    chown -h \$TARGET_UID:\$TARGET_GID /app/server 2>/dev/null || true
    
    # For most directories, just chown the directory itself (fast)
    for dir in uploads temp-uploads; do
        if [ -d "/app/server/\$dir" ]; then
            chown -h \$TARGET_UID:\$TARGET_GID "/app/server/\$dir" 2>/dev/null || true
        fi
    done
    
    # For prisma directory, we need recursive chown for database files
    if [ -d "/app/server/prisma" ]; then
        echo "   🔧 Fixing database permissions..."
        chown -hR \$TARGET_UID:\$TARGET_GID "/app/server/prisma" 2>/dev/null || true
    fi
    
    # For minio-data, we NEED recursive chown because the storage server creates subdirectories
    # and needs write access to all of them
    if [ -d "/app/server/minio-data" ]; then
        echo "   🔧 Fixing storage permissions..."
        chown -hR \$TARGET_UID:\$TARGET_GID "/app/server/minio-data" 2>/dev/null || true
    fi
    
    # Save current UID/GID to marker
    rm -f "\$UIDGID_MARKER"
    echo "\$CURRENT_OWNER" > "\$UIDGID_MARKER"
    chown -h \$TARGET_UID:\$TARGET_GID "\$UIDGID_MARKER" 2>/dev/null || true
    
    echo "   ✅ Ownership updated and cached"
fi

chmod 755 /app/server 2>/dev/null || echo "   ⚠️  chmod skipped"

# Verify critical directories are writable
if touch /app/server/.test-write 2>/dev/null; then
    rm -f /app/server/.test-write
    echo "   ✅ Storage directory is writable"
else
    echo "   ❌ FATAL: /app/server is NOT writable!"
    echo "   Check Docker volume permissions"
    ls -la /app/server 2>/dev/null || true
fi

echo "✅ Storage ready, starting services..."

# Start supervisor
exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
EOF

RUN chmod +x /app/start.sh

# Create volume mount points for bind mounts
VOLUME ["/app/server"]

# Expose ports
EXPOSE 3333 5487 9379 9378

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD curl -f http://localhost:5487 || exit 1

# Start application
CMD ["/app/start.sh"]