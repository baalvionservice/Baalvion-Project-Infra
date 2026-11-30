#!/bin/sh
# Writes a dated backup of the ai schema (and of local file storage, if used) into a directory.
#   DATABASE_URL=postgres://…  scripts/backup.sh /var/backups/baalvion-ai
# Object storage (S3) is not copied here: turn on versioning for the bucket instead.
# The dump holds customer data and encrypted keys: keep it private and off the app server.
set -eu
dest=${1:?usage: backup.sh <directory>}
: "${DATABASE_URL:?set DATABASE_URL}"
schema=${DB_SCHEMA:-ai}
stamp=$(date -u +%Y%m%dT%H%M%SZ)
umask 077
mkdir -p "$dest"
pg_dump --dbname="$DATABASE_URL" --schema="$schema" --format=custom --file="$dest/ai-$stamp.dump"
# A dump that cannot be listed cannot be restored.
pg_restore --list "$dest/ai-$stamp.dump" > /dev/null
if [ "${STORAGE_DRIVER:-local}" = "local" ] && [ -n "${STORAGE_LOCAL_DIR:-}" ] && [ -d "$STORAGE_LOCAL_DIR" ]; then
    tar -czf "$dest/ai-files-$stamp.tar.gz" -C "$STORAGE_LOCAL_DIR" .
fi
echo "$dest/ai-$stamp.dump"
