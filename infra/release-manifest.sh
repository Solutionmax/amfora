#!/usr/bin/env bash
# Builds and signs the update manifest for a published release, then writes it where
# the website serves it from. Vendor side only.
#
#   bash infra/release-manifest.sh X.Y.Z "$NOTES"
#
# The notes are what Settings shows before the update is installed: one line per change,
# English, one line per change; the notes that ship with the app are in the message files under
# releaseNotes.items (order in apps/web/src/app/settings/release-notes.ts).
#
# A security release adds the optional security block, from a JSON file:
#
#   SECURITY=security.json bash infra/release-manifest.sh X.Y.Z "$NOTES"
#
#   {
#     "level": "required",          required: red in the corner, cannot be hidden
#                                    recommended: amber, can be hidden until the next release
#     "fixed_in": "X.Y.Z",          the first version without the issue (at most this release);
#                                    installations below it get the level, later ones a normal update
#     "summary": "One line about the issue, English, at most 300 characters.",
#     "advisories": [
#       { "id": "CVE-2026-12345", "severity": "critical", "summary": "One line, at most 400 characters." }
#     ]
#   }
#
# severity is critical, high, medium or low; the worst one names the release ("closes a critical
# severity issue"). The block is signed with the rest. sign-release.js refuses a block that
# installations would ignore. A later ordinary release can carry the same block forward, so
# installations that skipped the security release still hear about it.
#
# The digest is read back from the registry rather than passed in, so the manifest can
# only ever point at an image that was really published under that tag.
set -euo pipefail

VERSION="${1:?usage: release-manifest.sh <version> [notes]}"
NOTES="${2:-}"
IMAGE="${IMAGE:-ghcr.io/solutionmax/amfora}"
OUT="${OUT:-site/releases/latest.json}"
SECURITY="${SECURITY:-}"

VERSION="${VERSION#v}"

if [ -n "$SECURITY" ] && [ ! -f "$SECURITY" ]; then
  echo "SECURITY=$SECURITY is not a file" >&2
  exit 1
fi

digest=$(docker buildx imagetools inspect "$IMAGE:$VERSION" 2>/dev/null |
  awk '/^Digest:/ { print $2; exit }')

[ -n "$digest" ] || {
  echo "Could not read a digest for $IMAGE:$VERSION. Is the release image published?" >&2
  exit 1
}

mkdir -p "$(dirname "$OUT")"
# Signed to a temporary file first: a refused security block must not leave half a manifest behind.
tmp="$OUT.tmp"
AMFORA_RELEASE_SECURITY_FILE="$SECURITY" \
  node "$(dirname "$0")/sign-release.js" "$VERSION" "$IMAGE" "$digest" "$NOTES" > "$tmp" || {
  rm -f "$tmp"
  exit 1
}
mv "$tmp" "$OUT"

echo "wrote $OUT for $VERSION -> $IMAGE@$digest${SECURITY:+ with the security block of $SECURITY}"
