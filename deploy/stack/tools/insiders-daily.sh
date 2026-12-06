#!/bin/bash
# Daily refresh of the Baalvion Insiders directory (www.marketunderworld.com).
# Cron: 30 6 * * *  (EDGAR's index for the previous US day is out by then).
# Every step is idempotent and reads a few days back, so a missed day is caught up next run.
# First run after a gap: RECENT=70 /opt/baalvion/stack/tools/insiders-daily.sh
set -u
exec 9>/var/lock/insiders-daily.lock
flock -n 9 || { echo "$(date -u +%FT%TZ) another run is in progress, skipped"; exit 0; }
T=/opt/baalvion/stack/tools/insiders-ingest.sh
RECENT=${RECENT:-4}
UK_FROM=$(date -u -d '-10 days' +%F)
fail=0
step() { local name=$1; shift; echo "== $(date -u +%FT%TZ) $name"; "$T" "$name" "$@" || { echo "!! $name failed (exit $?)"; fail=1; }; }
step daily-funds     ingest-sec-formd.js --recent="$RECENT"
step daily-companies ingest-sec-companies.js --recent="$RECENT"
step daily-uk        ingest-registry.js --country=uk --from="$UK_FROM"
step daily-flag      flag-service-addresses.js
# Retention for files sent with find-investors requests. Runs in the live container, where the
# private files volume is mounted (the import containers above do not have it).
echo "== $(date -u +%FT%TZ) help-files-purge"
docker exec baalvion-app-insiders-1 node scripts/purge-help-files.js || { echo "!! help-files-purge failed"; fail=1; }
echo "== $(date -u +%FT%TZ) done (failures: $fail)"
exit $fail
