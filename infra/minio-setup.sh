#!/bin/sh
# Storage System Automatic Setup Script
# Runs at every start, next to the storage server: the bucket, and the account of the app with
# rights on that bucket only. The server keeps its accounts in the metadata that start.sh clears
# at every start, so the account is made again each time from .storage-credentials.
# No user intervention required

set -e

# Skip internal storage setup when external S3 is configured. The internal storage never
# starts in this mode (see start-minio.sh), and nothing here may touch the operator's settings.
if [ "$ENABLE_S3" = "true" ]; then
    echo "[STORAGE-SYSTEM-SETUP] External S3 enabled (ENABLE_S3=true)"
    echo "[STORAGE-SYSTEM-SETUP] Skipping internal storage setup"
    exit 0
fi

ROOT_ACCOUNT="/run/amfora-storage-root"
APP_ACCOUNT="/app/server/.storage-credentials"
READY_FLAG="/run/amfora-storage-ready"
POLICY_FILE="/run/amfora-storage-policy.json"
POLICY_NAME="amfora-app"

echo "[STORAGE-SYSTEM-SETUP] Starting storage system configuration..."

# Wait for storage system to start (managed by supervisor)
echo "[STORAGE-SYSTEM-SETUP] Waiting for storage system to start..."
MAX_RETRIES=60
RETRY_COUNT=0

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if curl -sf http://127.0.0.1:9379/minio/health/live > /dev/null 2>&1; then
        echo "[STORAGE-SYSTEM-SETUP]   ✓ Storage system is responding"
        break
    fi
    RETRY_COUNT=$((RETRY_COUNT + 1))
    [ $((RETRY_COUNT % 10)) -eq 0 ] && echo "[STORAGE-SYSTEM-SETUP]   Waiting... ($RETRY_COUNT/$MAX_RETRIES)"
    sleep 1
done

if [ $RETRY_COUNT -eq $MAX_RETRIES ]; then
    echo "[STORAGE-SYSTEM-SETUP] ✗ Storage system failed to start"
    exit 1
fi

# Get target UID/GID from environment or default
TARGET_UID=${AMFORA_UID:-$(id -u amfora 2>/dev/null || echo 1001)}
TARGET_GID=${AMFORA_GID:-$(id -g amfora 2>/dev/null || echo 1001)}

# Ensure home directory exists with correct ownership
if [ "$(id -u)" = "0" ]; then
    mkdir -p /home/amfora/.mc 2>/dev/null || true  # the client makes it itself when root may not
    chown -hR "$TARGET_UID:$TARGET_GID" /home/amfora 2>/dev/null || true
fi

# Run the storage client as target user
# It writes its config under $HOME. Without these, su-exec keeps root's HOME and the client tries
# to create /.mc, which fails on hosts that mount the data directory read only for root
# (reported on UNRAID as: mc: <ERROR> mkdir /.mc: permission denied).
storage_client() {
    if [ "$(id -u)" = "0" ]; then
        su-exec "$TARGET_UID:$TARGET_GID" env HOME=/home/amfora MC_CONFIG_DIR=/home/amfora/.mc mcli "$@"
    else
        HOME=/home/amfora MC_CONFIG_DIR=/home/amfora/.mc mcli "$@"
    fi
}

# As the owner first: on some network shares root may not read a file that is private to somebody else.
saved() {
    { su-exec "$TARGET_UID:$TARGET_GID" cat "$1" 2>/dev/null || cat "$1"; } | sed -n "s/^$2=//p" | head -n 1
}

fail() {
    echo "[STORAGE-SYSTEM-SETUP] ✗ $1"
    [ -n "$2" ] && echo "[STORAGE-SYSTEM-SETUP]   $2"
    echo "[STORAGE-SYSTEM-SETUP] Debug: UID/GID=$TARGET_UID:$TARGET_GID, User=$(whoami)"
    exit 1
}

BUCKET=$(saved "$APP_ACCOUNT" S3_BUCKET_NAME)
APP_KEY=$(saved "$APP_ACCOUNT" S3_ACCESS_KEY)
APP_SECRET=$(saved "$APP_ACCOUNT" S3_SECRET_KEY)

# The addresses with the accounts go to the client through its environment: no password on a
# command line and none in the client's own config file.
MC_HOST_root="http://$(saved "$ROOT_ACCOUNT" MINIO_ROOT_USER):$(saved "$ROOT_ACCOUNT" MINIO_ROOT_PASSWORD)@127.0.0.1:9379"
MC_HOST_app="http://$APP_KEY:$APP_SECRET@127.0.0.1:9379"
export MC_HOST_root MC_HOST_app

# Create bucket (idempotent - won't fail if exists)
echo "[STORAGE-SYSTEM-SETUP] Ensuring storage bucket exists: $BUCKET..."
out=$(storage_client mb --ignore-existing "root/$BUCKET" 2>&1) || fail "Failed to create bucket" "$out"

# Set bucket policy to private (always reapply)
echo "[STORAGE-SYSTEM-SETUP] Setting bucket policy..."
storage_client anonymous set none "root/$BUCKET" > /dev/null 2>&1 || true

# The account Amfora works with: what it does with files, in its own bucket, and nothing else.
echo "[STORAGE-SYSTEM-SETUP] Setting up the storage account of Amfora..."
rm -f "$POLICY_FILE"
cat > "$POLICY_FILE" <<POLICY
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetBucketLocation", "s3:ListBucket", "s3:ListBucketMultipartUploads"],
      "Resource": ["arn:aws:s3:::$BUCKET"]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:AbortMultipartUpload",
        "s3:ListMultipartUploadParts"
      ],
      "Resource": ["arn:aws:s3:::$BUCKET/*"]
    }
  ]
}
POLICY
chmod 644 "$POLICY_FILE"
out=$(storage_client admin policy create root "$POLICY_NAME" "$POLICY_FILE" 2>&1) || fail "Failed to set the rights of the storage account" "$out"
out=$(printf '%s\n%s\n' "$APP_KEY" "$APP_SECRET" | storage_client admin user add root 2>&1) || fail "Failed to make the storage account" "$out"
# Says so and fails when the rights were attached before; the check below is what counts.
storage_client admin policy attach root "$POLICY_NAME" --user "$APP_KEY" > /dev/null 2>&1 || true
out=$(storage_client ls "app/$BUCKET" 2>&1 > /dev/null) || fail "The storage account cannot reach its bucket" "$out"

# server-start.sh waits for this.
touch "$READY_FLAG"

echo "[STORAGE-SYSTEM-SETUP] ✓✓✓ Storage system configured successfully!"
echo "[STORAGE-SYSTEM-SETUP]   Bucket: $BUCKET"
echo "[STORAGE-SYSTEM-SETUP]   Credentials: .storage-credentials"

exit 0
