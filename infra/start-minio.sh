#!/bin/sh
# Start the bundled storage server (Silo, a fork of MinIO) and prepare its two accounts:
#   root   random name and password, only used by minio-setup.sh, never on the data volume. It keeps
#          what goes out over the network limited; a program that runs as the amfora user can find it.
#   app    random name and password, rights on the one bucket of Amfora, kept in .storage-credentials
# This script MUST run as root to fix permissions, then drops to amfora user

set -e

# Skip internal storage when external S3 is configured, so presigned URLs never
# point back at the internal storage instead of the operator's S3 provider.
if [ "$ENABLE_S3" = "true" ]; then
    echo "[STORAGE-SYSTEM] External S3 enabled (ENABLE_S3=true)"
    echo "[STORAGE-SYSTEM] Skipping internal storage system"
    # Keep supervisor happy by sleeping forever instead of exiting: the [program:minio]
    # entry in supervisord.conf has autorestart=true, so exiting would just be
    # restarted in a loop. Sleeping avoids templating supervisord.conf per ENABLE_S3.
    exec tail -f /dev/null
fi

DATA_DIR="${MINIO_DATA_DIR:-/app/server/minio-data}"
ROOT_ACCOUNT="/run/amfora-storage-root"
APP_ACCOUNT="/app/server/.storage-credentials"
# What releases up to 2.6.0 used. Its account no longer exists, so it opens nothing here. It stays
# because it names the bucket of an older installation, and because 2.6.0 needs it to start again.
OLD_ACCOUNT="/app/server/.minio-credentials"
MINIO_USER="amfora"

echo "[STORAGE-SYSTEM] Initializing storage..."

# USE ENVIRONMENT VARIABLES: Allow runtime UID/GID configuration
# Falls back to amfora user's UID/GID if not specified
MINIO_UID=${AMFORA_UID:-$(id -u $MINIO_USER 2>/dev/null || echo "1001")}
MINIO_GID=${AMFORA_GID:-$(id -g $MINIO_USER 2>/dev/null || echo "1001")}

echo "[STORAGE-SYSTEM]   Target user: $MINIO_USER (UID:$MINIO_UID, GID:$MINIO_GID)"

# As the owner first: on some network shares root may not read a file that is private to somebody else.
saved() {
    { su-exec "$MINIO_UID:$MINIO_GID" cat "$1" 2>/dev/null || cat "$1" 2>/dev/null; } | sed -n "s/^$2=//p" | head -n 1
}

# Every bucket is a folder in the data directory. An installation created before the rename keeps
# its files in the old bucket. Never create a second, empty bucket next to it: that would hide
# every existing upload.
storage_bucket() {
    if [ -n "$MINIO_BUCKET" ]; then
        echo "$MINIO_BUCKET"
        return
    fi
    for name in amfora-files "$(saved "$APP_ACCOUNT" S3_BUCKET_NAME)" "$(saved "$OLD_ACCOUNT" S3_BUCKET_NAME)"; do
        case "$name" in "" | .* | *[!A-Za-z0-9._-]*) continue ;; esac
        if [ -d "$DATA_DIR/$name" ]; then
            echo "$name"
            return
        fi
    done
    echo amfora-files
}

# The root account lives as long as the container. Nothing that is kept depends on it.
if [ ! -s "$ROOT_ACCOUNT" ]; then
    ROOT_KEY=$(openssl rand -hex 10)
    ROOT_SECRET=$(openssl rand -hex 20)
    (
        umask 077
        printf 'MINIO_ROOT_USER=%s\nMINIO_ROOT_PASSWORD=%s\n' "$ROOT_KEY" "$ROOT_SECRET" > "$ROOT_ACCOUNT.new"
        mv -f "$ROOT_ACCOUNT.new" "$ROOT_ACCOUNT"
    )
fi

# The account of the app stays the same over restarts, so that links that were just made keep working.
# It is written before the storage server starts: a large installation can take a while to get there.
APP_KEY=$(saved "$APP_ACCOUNT" S3_ACCESS_KEY)
APP_SECRET=$(saved "$APP_ACCOUNT" S3_SECRET_KEY)
case "$APP_KEY$APP_SECRET" in *[!0-9a-f]*) APP_KEY="" ;; esac
if [ -z "$APP_KEY" ] || [ -z "$APP_SECRET" ]; then
    echo "[STORAGE-SYSTEM]   Making a storage account for Amfora"
    APP_KEY=$(openssl rand -hex 10)
    APP_SECRET=$(openssl rand -hex 20)
fi
BUCKET=$(storage_bucket)

# The data directory belongs to the amfora user, so that user writes here and not root: root would
# follow a link that was put in the way. Half a file is never seen, because it is moved in place. A
# full disk leaves the account of the last start, which still works.
chown -h "$MINIO_UID:$MINIO_GID" "$(dirname "$APP_ACCOUNT")" 2>/dev/null || true
if ! su-exec "$MINIO_UID:$MINIO_GID" sh -c '
    umask 077
    new_file=$(mktemp "$1.XXXXXX") || exit 1
    cat > "$new_file" && mv -f "$new_file" "$1" && exit 0
    rm -f "$new_file"
    exit 1
' sh "$APP_ACCOUNT" <<APP
S3_ENDPOINT=127.0.0.1
S3_PORT=9379
S3_ACCESS_KEY=$APP_KEY
S3_SECRET_KEY=$APP_SECRET
S3_BUCKET_NAME=$BUCKET
S3_REGION=us-east-1
S3_USE_SSL=false
S3_FORCE_PATH_STYLE=true
APP
then
    echo "[STORAGE-SYSTEM] ⚠️  WARNING: Could not write $APP_ACCOUNT. Is the disk full, or read only?"
fi

# Ensure directory exists and has correct permissions
if [ "$(id -u)" = "0" ]; then
    mkdir -p "$DATA_DIR"

    # CRITICAL: the storage server needs write access to ALL subdirectories for multipart uploads.
    # Look for something with another owner before doing an expensive recursive chown.
    if [ -n "$(find "$DATA_DIR" \( ! -user "$MINIO_UID" -o ! -group "$MINIO_GID" \) -print -quit 2>/dev/null)" ]; then
        echo "[STORAGE-SYSTEM]   Fixing storage permissions recursively..."
        chown -hR "$MINIO_UID:$MINIO_GID" "$DATA_DIR" 2>/dev/null || true
        echo "[STORAGE-SYSTEM]   ✓ Permissions fixed (owner: ${MINIO_UID}:${MINIO_GID})"
    else
        echo "[STORAGE-SYSTEM]   ✓ Permissions already correct"
    fi
    
    chmod 755 "$DATA_DIR" 2>/dev/null || true
else
    echo "[STORAGE-SYSTEM] ⚠️  WARNING: Not running as root"
fi

# Verify directory is writable (test as amfora with detected UID:GID)
su-exec "$MINIO_UID:$MINIO_GID" sh -c "
    if ! touch '$DATA_DIR/.test-write' 2>/dev/null; then
        echo '[STORAGE-SYSTEM] ❌ FATAL: Still cannot write to $DATA_DIR'
        ls -la '$DATA_DIR'
        echo '[STORAGE-SYSTEM] This should not happen after chown!'
        exit 1
    fi
    rm -f '$DATA_DIR/.test-write'
    echo '[STORAGE-SYSTEM]   ✓ Write test passed'
"

MINIO_ROOT_USER=$(saved "$ROOT_ACCOUNT" MINIO_ROOT_USER)
MINIO_ROOT_PASSWORD=$(saved "$ROOT_ACCOUNT" MINIO_ROOT_PASSWORD)
export MINIO_ROOT_USER MINIO_ROOT_PASSWORD

echo "[STORAGE-SYSTEM] Starting storage server on 0.0.0.0:9379 as user amfora..."

# Execute storage system as amfora user (dropping from root)
exec su-exec "$MINIO_UID:$MINIO_GID" /usr/local/bin/silo server "$DATA_DIR" \
    --address 0.0.0.0:9379 \
    --console-address 0.0.0.0:9378
