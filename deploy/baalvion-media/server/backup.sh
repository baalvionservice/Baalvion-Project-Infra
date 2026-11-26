#!/usr/bin/env bash
# Nightly: the whole database (logins and Baalvion Media records) and the encrypted uploads. Keeps 14 days.
# MEDIA_UPLOAD_KEY is deliberately not included: keep a copy of it somewhere else.
set -euo pipefail
umask 077
HERE=$(cd "$(dirname "$0")" && pwd)
DIR=${BACKUP_DIR:-/opt/baalvion/backups/media-daily}
mkdir -p "$DIR"
trap '"$HERE/alert.sh" "Baalvion Media backup FAILED" "The nightly backup failed on $(hostname). Check /var/log/baalvion-media-backup.log" || true' ERR
stamp=$(date -u +%Y%m%dT%H%M%SZ)
db="$DIR/db-$stamp.dump"
docker exec baalvion-postgres pg_dump -U baalvion_app -d baalvion --format=custom > "$db"
# A dump that cannot be listed is not a backup.
docker exec -i baalvion-postgres pg_restore --list < "$db" > /dev/null
docker run --rm -v baalvion-media_uploads:/data:ro alpine tar -C /data -cz . > "$DIR/uploads-$stamp.tar.gz"
find "$DIR" -type f -mtime +14 -delete
echo "$(date -u +%FT%TZ) backup ok $(du -h "$db" | cut -f1)"
