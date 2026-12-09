#!/usr/bin/env bash
# Dumps the brand schema (which holds personal data) to an owner-only file.
# Usage: DATABASE_URL=postgres://... scripts/backup-media.sh /path/to/backup-folder
# Uploaded documents and MEDIA_UPLOAD_KEY must be backed up too, and kept apart from each other.
set -euo pipefail
umask 077
dir="${1:?Give a folder for the backup}"
mkdir -p "$dir"
file="$dir/brand-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump "${DATABASE_URL:?Set DATABASE_URL}" --schema=brand --format=custom --file="$file"
pg_restore --list "$file" >/dev/null
echo "$file"
