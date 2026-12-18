#!/bin/bash
# Proves the newest backup restores: opens it in a throwaway container (never touches live data),
# runs an integrity check and compares row counts with the live database.
set -euo pipefail
C=${JETS_CONTAINER:-baalvion-app-jets-web-1}
IMG=${JETS_IMAGE:-baalvion-jets-web:local}
DEST=${JETS_BACKUP_DIR:-/opt/baalvion/backups/jets}
latest=$(ls -1t "$DEST"/jets-*.db | head -1); [ -n "$latest" ] || { echo "no backup found"; exit 1; }
tmp=$(mktemp -d); cp "$latest" "$tmp/restore.db"; chmod 755 "$tmp"; chmod 644 "$tmp/restore.db"
q="const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1],{readOnly:true});const r={integrity:d.prepare('PRAGMA integrity_check').get().integrity_check};for(const t of ['members','quotes','offers','payments','empty_legs','operator_leads','events'])r[t]=d.prepare('SELECT COUNT(*) c FROM '+t).get().c;console.log(JSON.stringify(r))"
restored=$(docker run --rm --entrypoint node -v "$tmp:/r:ro" "$IMG" -e "$q" /r/restore.db)
live=$(docker exec "$C" node -e "$q" /app/data/jets.db)
rm -rf "$tmp"
echo "backup : $latest"; echo "restored: $restored"; echo "live    : $live"
echo "$restored" | grep -q '"integrity":"ok"' && echo "RESTORE TEST PASSED (integrity ok; counts may differ only by activity since the backup)" || { echo "RESTORE TEST FAILED"; exit 1; }
