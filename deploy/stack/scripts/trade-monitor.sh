#!/usr/bin/env bash
# Health check for the trade platform on the production box. Prints "ok" or the list of
# problems; with NTFY_URL set it also pushes an alert, at most once an hour per problem set.
#
# Install once on the box (every 5 minutes):
#   install -m 600 /dev/null /opt/baalvion/stack/monitor.env
#   echo 'NTFY_URL=https://ntfy.sh/<a-long-random-topic>' >> /opt/baalvion/stack/monitor.env
#   ( crontab -l 2>/dev/null; echo '*/5 * * * * /opt/baalvion/stack/scripts/trade-monitor.sh >> /var/log/baalvion-trade-monitor.log 2>&1' ) | crontab -
# Subscribe to the same topic in the ntfy phone app to receive the alerts.
#
# This runs on the box it watches, so it cannot report the box itself going down. Pair it
# with an outside uptime check on https://trade.baalvion.com/api/health.
set -uo pipefail

ENV_FILE="${MONITOR_ENV:-/opt/baalvion/stack/monitor.env}"
# shellcheck disable=SC1090
[ -f "$ENV_FILE" ] && . "$ENV_FILE"
NETWORK="${DOCKER_NETWORK:-baalvion_default}"
BACKUP_DIR="${BACKUP_DIR:-/opt/baalvion/backups/nightly}"
STATE="${MONITOR_STATE:-/tmp/baalvion-trade-monitor.last}"

failed=()

# 1. Containers the trade platform depends on: running and, where defined, healthy.
for c in baalvion-app-gti-web-1 baalvion-app-trade-1 baalvion-app-commerce-1 baalvion-app-platform-1 \
         baalvion-app-payments-1 baalvion-postgres baalvion-neo4j; do
  status=$(docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$c" 2>/dev/null || echo missing)
  case "$status" in
    running/healthy|running/none) ;;
    *) failed+=("$c is $status") ;;
  esac
done

# 2. The trade app's own health endpoint (checks its database), from inside the network.
code=$(docker run --rm --network "$NETWORK" curlimages/curl -s -o /dev/null -m 10 -w '%{http_code}' \
  http://app-gti-web:9003/api/health 2>/dev/null || echo 000)
[ "$code" = 200 ] || failed+=("trade /api/health answered $code")

# 3. The public site, through Cloudflare and Caddy.
pub=$(curl -s -o /dev/null -m 15 -w '%{http_code}' https://trade.baalvion.com/ || echo 000)
[ "$pub" = 200 ] || failed+=("https://trade.baalvion.com answered $pub")

# 4. Disk space.
used=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
[ "$used" -lt 85 ] || failed+=("disk ${used}% full")

# 5. A nightly backup newer than 26 hours (only once backups are installed).
if [ -d "$BACKUP_DIR" ]; then
  [ -n "$(find "$BACKUP_DIR" -name 'baalvion-*.sql.gz' -mmin -1560 -print -quit)" ] \
    || failed+=("no database backup in the last 26 hours")
fi

if [ ${#failed[@]} -eq 0 ]; then
  echo "$(date -u +%FT%TZ) ok"
  rm -f "$STATE"
  exit 0
fi

message="Baalvion Trade problem: $(IFS='; '; echo "${failed[*]}")"
echo "$(date -u +%FT%TZ) $message"
# Alert when the problem set changes, or hourly while it lasts.
digest=$(printf %s "$message" | md5sum | cut -c1-32)
last=$(cat "$STATE" 2>/dev/null || true)
if [ -n "${NTFY_URL:-}" ] && { [ "${last%% *}" != "$digest" ] || [ -n "$(find "$STATE" -mmin +60 2>/dev/null)" ]; }; then
  curl -fsS -m 10 -H 'Priority: high' -H 'Title: Baalvion Trade' -d "$message" "$NTFY_URL" >/dev/null \
    && echo "$digest $(date -u +%s)" > "$STATE"
fi
exit 1
