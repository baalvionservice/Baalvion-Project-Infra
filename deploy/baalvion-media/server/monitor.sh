#!/usr/bin/env bash
# Every five minutes. Emails when something breaks and again when it recovers, not every run.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
STATE=${STATE_FILE:-/var/tmp/baalvion-media-monitor.state}
SITE=${SITE:-https://media.baalvion.com}
failed=()
code() { curl -s -o /dev/null -m 20 -w '%{http_code}' "$1"; }
[ "$(code "$SITE/")" = 200 ] || failed+=("site is not answering")
# 401 means the web app reached the service and the service asked for a sign-in.
[ "$(code "$SITE/brand-bff/media/brand/me")" = 401 ] || failed+=("service is not answering")
for name in service web admin clamav; do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "baalvion-media-$name-1" 2>/dev/null)" = healthy ] || failed+=("container $name unhealthy")
done
# Up is not the same as working: report requests the service failed to handle.
errors=$(docker logs --since "${ERROR_WINDOW:-6m}" baalvion-media-service-1 2>&1 | grep -c '\[BaalvionMedia\] unexpected error' || true)
# The wording stays the same however many there are, so one problem sends one email.
[ "${errors:-0}" -lt "${ERROR_LIMIT:-1}" ] || failed+=("service is logging errors (see docker logs baalvion-media-service-1)")
used=$(df -P / | awk 'NR==2 {gsub("%",""); print $5}')
[ "$used" -lt 85 ] || failed+=("disk ${used}% full")
find "${BACKUP_DIR:-/opt/baalvion/backups/media-daily}" -name 'db-*.dump' -mmin -1560 2>/dev/null | grep -q . || failed+=("no backup in the last 26 hours")
now="${failed[*]:-ok}"
before=$(cat "$STATE" 2>/dev/null || echo ok)
echo "$(date -u +%FT%TZ) $now"
[ "$now" = "$before" ] && exit 0
if [ "$now" = ok ]; then subject="Baalvion Media recovered"; text="Everything is answering again. Before: $before"
else subject="Baalvion Media PROBLEM"; text="$now"; fi
# Remember the state only once the alert is out, so a failed send is retried.
"$HERE/alert.sh" "$subject" "$text" && echo "$now" > "$STATE"
