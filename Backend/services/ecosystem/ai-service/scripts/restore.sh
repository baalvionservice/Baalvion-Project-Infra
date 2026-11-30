#!/bin/sh
# Restores a backup into an EMPTY database. It never overwrites: if the schema already exists it
# stops, so a mistake cannot destroy the live data.
#   DATABASE_URL=postgres://…/empty_db  scripts/restore.sh ai-20270101T000000Z.dump
set -eu
file=${1:?usage: restore.sh <file.dump>}
: "${DATABASE_URL:?set DATABASE_URL of an empty database}"
schema=${DB_SCHEMA:-ai}
exists=$(psql "$DATABASE_URL" -Atc "SELECT 1 FROM information_schema.schemata WHERE schema_name = '$schema'")
if [ -n "$exists" ]; then
    echo "The $schema schema already exists in this database. Restore into an empty one." >&2
    exit 1
fi
pg_restore --dbname="$DATABASE_URL" --exit-on-error --no-owner "$file"
echo "Restored. Point the service at this database and run: node scripts/check.js"
