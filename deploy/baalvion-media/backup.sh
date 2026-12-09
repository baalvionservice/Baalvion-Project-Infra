#!/usr/bin/env bash
# Daily backup of the brand schema and the encrypted uploads. Keeps 14 days.
#   DATABASE_URL=postgres://… BACKUP_DIR=/var/backups/baalvion-media ./backup.sh
# Copy BACKUP_DIR off the server. Keep MEDIA_UPLOAD_KEY somewhere else: without it uploads are unreadable.
set -euo pipefail
umask 077
: "${DATABASE_URL:?}" "${BACKUP_DIR:?}"
alert() { [ -n "${NTFY_URL:-}" ] && curl -fsS -m 10 -H 'Priority: high' -d "$1" "$NTFY_URL" >/dev/null || true; }
trap 'alert "Baalvion Media backup FAILED on $(hostname)"' ERR
stamp=$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$BACKUP_DIR"
pg_dump "$DATABASE_URL" --schema=brand --format=custom --file="$BACKUP_DIR/brand-$stamp.dump"
pg_restore --list "$BACKUP_DIR/brand-$stamp.dump" >/dev/null
docker run --rm -v "${UPLOAD_VOLUME:-baalvion-media_uploads}:/data:ro" alpine tar -C /data -cz . > "$BACKUP_DIR/uploads-$stamp.tar.gz"
find "$BACKUP_DIR" -type f \( -name 'brand-*.dump' -o -name 'uploads-*.tar.gz' \) -mtime +14 -delete
echo "backup ok: $stamp"
