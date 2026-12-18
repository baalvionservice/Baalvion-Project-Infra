#!/bin/bash
# Nightly consistent backup of the Baalvion Jets database (SQLite) on the production server.
# Install: copy to /opt/baalvion/jets-ops/ and add /etc/cron.d/baalvion-jets  ->  30 20 * * * root /opt/baalvion/jets-ops/backup.sh
set -euo pipefail
C=${JETS_CONTAINER:-baalvion-app-jets-web-1}
DEST=${JETS_BACKUP_DIR:-/opt/baalvion/backups/jets}
KEEP_DAYS=${JETS_KEEP_DAYS:-14}
mkdir -p "$DEST"; chmod 700 "$DEST"
out="$DEST/jets-$(date -u +%F-%H%M).db"
# VACUUM INTO writes a consistent copy even while the site is running.
docker exec "$C" node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('/app/data/jets.db');d.exec(\"VACUUM INTO '/tmp/backup.db'\");d.close()"
docker cp "$C:/tmp/backup.db" "$out"; docker exec "$C" rm -f /tmp/backup.db
chmod 600 "$out"
find "$DEST" -name 'jets-*.db' -mtime +"$KEEP_DAYS" -delete
echo "backup ok: $out ($(stat -c %s "$out") bytes)"
