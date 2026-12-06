#!/bin/bash
# One-off catch-up after a gap: runs the daily refresh over the last RECENT days, logged.
echo "== $(date -u +%FT%TZ) catch-up (RECENT=${RECENT:-70})"
RECENT=${RECENT:-70} exec /opt/baalvion/stack/tools/insiders-daily.sh
