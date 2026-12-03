#!/usr/bin/env bash
# Nightly backup of the shared production database. Keeps the last $KEEP_DAYS days.
#
# Install once on the box. The server clock is UTC; 21:30 UTC is 03:00 IST, the quietest hour:
#   ( crontab -l 2>/dev/null; echo '30 21 * * */opt/baalvion/stack/scripts/pg-backup.sh >> /opt/baalvion/backups/nightly/backup.log 2>&1' ) | crontab -
#
# Restore test (into a scratch database, never over the live one):
#   docker exec baalvion-postgres sh -c 'createdb -U "$POSTGRES_USER" restore_test'
#   gunzip -c /opt/baalvion/backups/nightly/<file>.sql.gz | docker exec -i baalvion-postgres sh -c 'psql -q -U "$POSTGRES_USER" -d restore_test'
#   docker exec baalvion-postgres sh -c 'dropdb -U "$POSTGRES_USER" restore_test'
#
# The backups stay on the same disk as the database, so they protect against bad
# migrations and mistakes, not against losing the server. Copy them off the box too
# (object storage) before the public launch.
set -euo pipefail

PG_CONTAINER="${PG_CONTAINER:-baalvion-postgres}"
DEST="${DEST:-/opt/baalvion/backups/nightly}"
KEEP_DAYS="${KEEP_DAYS:-14}"
MIN_FREE_GB="${MIN_FREE_GB:-10}"

mkdir -p "$DEST"
free_gb=$(df -BG --output=avail "$DEST" | tail -1 | tr -dc '0-9')
if [ "$free_gb" -lt "$MIN_FREE_GB" ]; then
  echo "$(date -u +%FT%TZ) SKIPPED: only ${free_gb}G free on backup disk (minimum ${MIN_FREE_GB}G)" >&2
  exit 1
fi

file="$DEST/baalvion-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
tmp="$file.partial"
docker exec "$PG_CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip -9 > "$tmp"
gzip -t "$tmp"
mv "$tmp" "$file"
echo "$(date -u +%FT%TZ) OK $file $(du -h "$file" | cut -f1)"

find "$DEST" -name 'baalvion-*.sql.gz' -mtime +"$KEEP_DAYS" -print -delete
