#!/usr/bin/env bash
# Run every few minutes from cron. Alerts through ntfy when something is down.
#   NTFY_URL=https://ntfy.example/topic ./monitor.sh
set -uo pipefail
failed=()
check() { curl -fsS -m 10 -o /dev/null "$2" || failed+=("$1"); }
check site "${SITE_CHECK:-http://127.0.0.1:3035/}"
check admin "${ADMIN_CHECK:-http://127.0.0.1:3040/}"
for name in service web admin clamav; do
  state=$(docker inspect -f '{{.State.Status}}' "baalvion-media-$name-1" 2>/dev/null)
  [ "$state" = running ] || failed+=("container $name")
done
[ "$(docker inspect -f '{{.State.Health.Status}}' baalvion-media-service-1 2>/dev/null)" = healthy ] || failed+=("service health")
used=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
[ "$used" -lt 85 ] || failed+=("disk ${used}% full")
if [ ${#failed[@]} -gt 0 ]; then
  message="Baalvion Media problem: ${failed[*]}"
  echo "$message"
  [ -n "${NTFY_URL:-}" ] && curl -fsS -m 10 -H 'Priority: high' -d "$message" "$NTFY_URL" >/dev/null
  exit 1
fi
echo ok
