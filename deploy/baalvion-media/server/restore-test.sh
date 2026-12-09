#!/usr/bin/env bash
# Proves the newest backup can be restored. It restores into a throwaway database container,
# counts what came back, and removes the container. The live database is never touched.
#   restore-test.sh                       newest backup in BACKUP_DIR
# Exits non-zero, and emails if alert.sh works, when anything is wrong.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
DIR=${BACKUP_DIR:-/opt/baalvion/backups/media-daily}
IMAGE=${RESTORE_IMAGE:-postgres:15-alpine}
NAME="media-restore-test-$$"

fail() {
  echo "$(date -u +%FT%TZ) restore test FAILED: $1" >&2
  [ -n "${NO_ALERT:-}" ] || "$HERE/alert.sh" "Baalvion Media restore test FAILED" "$1" || true
  exit 1
}
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT

db=$(ls -1 "$DIR"/db-*.dump 2>/dev/null | tail -1 || true)
[ -n "$db" ] || fail "no database backup in $DIR"
stamp=$(basename "$db" .dump); stamp=${stamp#db-}
uploads="$DIR/uploads-$stamp.tar.gz"
[ -f "$uploads" ] || fail "no uploads archive for $stamp"
tar -tzf "$uploads" >/dev/null || fail "uploads archive $stamp is damaged"

docker run -d --name "$NAME" -e POSTGRES_PASSWORD=restore -e POSTGRES_DB=restore "$IMAGE" >/dev/null || fail "could not start a test database"
ready=
for _ in $(seq 1 60); do
  if docker exec "$NAME" pg_isready -q -h 127.0.0.1; then ready=1; break; fi
  sleep 1
done
[ -n "$ready" ] || fail "test database did not start"

docker exec -i "$NAME" pg_restore -U postgres -d restore --no-owner --no-privileges --exit-on-error < "$db" >/dev/null || fail "backup $stamp did not restore"

count() { docker exec "$NAME" psql -U postgres -d restore -tAc "$1"; }
tables=$(count "select count(*) from information_schema.tables where table_schema = 'brand'")
[ "$tables" -gt 0 ] || fail "backup $stamp holds no Baalvion Media tables"
audit=$(count "select count(*) from brand.audit_events") || fail "the audit log is missing from backup $stamp"

echo "$(date -u +%FT%TZ) restore ok $stamp: $tables tables, $audit audit entries, uploads readable"
