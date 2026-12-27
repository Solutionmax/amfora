#!/bin/sh
# Load storage system credentials and export as environment variables

CREDENTIALS_FILE="/app/server/.storage-credentials"

if [ "$ENABLE_S3" = "true" ]; then
    # External S3 is configured by the operator's own S3_* env vars. Never load a
    # (possibly stale, left over from a prior internal-storage run) credentials file
    # here, or it would silently overwrite those settings with the internal ones.
    echo "[AMFORA] External S3 enabled (ENABLE_S3=true), skipping internal storage credentials"
elif [ -f "$CREDENTIALS_FILE" ]; then
    echo "[AMFORA] Loading storage system credentials..."
    
    # Only the settings of the storage. The file belongs to the user that runs the app and this runs as
    # root, so a line such as PATH=... or LD_PRELOAD=... must not get through. Read as that user first: on some
    # network shares root may not read a file that is private to somebody else.
    while IFS= read -r line; do
        case "$line" in
            S3_*=*) export "$line" ;;
        esac
    done <<CREDENTIALS
$(su-exec "${AMFORA_UID:-$(id -u amfora)}:${AMFORA_GID:-$(id -g amfora)}" cat "$CREDENTIALS_FILE" 2>/dev/null || cat "$CREDENTIALS_FILE")
CREDENTIALS
    
    echo "[AMFORA] ✓ Storage system credentials loaded"
else
    echo "[AMFORA] ⚠ Storage system credentials not found at $CREDENTIALS_FILE"
    echo "[AMFORA] ⚠ No S3 configured - check your setup"
fi


