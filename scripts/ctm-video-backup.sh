#!/usr/bin/env bash
# Copies the Control The Market video files from the server to this computer.
#
#   bash scripts/ctm-video-backup.sh [folder]
#
# The default folder is ~/Baalvion-Backups/ctm-media. Each run makes one dated .tar file and keeps the
# newest 7. It only reads from the server. Needs `ssh baalvion-prod` to work. Run it on your own
# computer, for example once a week; a copy on the same server is not a backup.
set -euo pipefail

HOST="${CTM_BACKUP_HOST:-baalvion-prod}"
DEST="${1:-$HOME/Baalvion-Backups/ctm-media}"
KEEP=7
stamp="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DEST"
cd "$DEST" # relative names below: tar on Windows reads "C:" as a computer name
trap 'rm -f "ctm-media-$stamp.tar.part"' ERR

# The service image already has tar, so nothing is downloaded on the server.
ssh "$HOST" 'docker run --rm --entrypoint tar -v baalvion_ctm_media:/ctmdata:ro controlthemarket-service:local cf - -C /ctmdata .' > "ctm-media-$stamp.tar.part"

# A broken copy must never count as a backup.
tar tf "ctm-media-$stamp.tar.part" > /dev/null
mv "ctm-media-$stamp.tar.part" "ctm-media-$stamp.tar"

# shellcheck disable=SC2012
ls -1t ctm-media-*.tar | tail -n +$((KEEP + 1)) | while read -r old; do rm -f "$old"; done
echo "Saved $DEST/ctm-media-$stamp.tar ($(du -h "ctm-media-$stamp.tar" | cut -f1)); $(ls -1 ctm-media-*.tar | wc -l) kept."
