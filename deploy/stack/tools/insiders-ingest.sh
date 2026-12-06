#!/bin/bash
set -e
name=$1; script=$2; shift 2
live=baalvion-app-insiders-1
keyfile=/opt/baalvion/stack/secrets/companies-house.key
# Files under overlay/ (same relative path as in /app) replace the image's copy, so a merged fix
# can be run before the image is rebuilt. Empty the overlay once the image catches up.
overlay=/opt/baalvion/ingest-cache/overlay
image=$(docker inspect $live --format '{{.Config.Image}}')
net=$(docker inspect $live --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' | awk '{print $1}')
mounts=()
if [ -d "$overlay" ]; then
  while IFS= read -r f; do
    rel=${f#$overlay/}
    mounts+=(-v "$f:/app/$rel:ro")
    echo "[ingest] overlay: /app/$rel" >&2
  done < <(find "$overlay" -type f -name '*.js')
fi
env_stream() {
  docker inspect $live --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -v '^NODE_OPTIONS='
  if [ -r "$keyfile" ]; then printf 'COMPANIES_HOUSE_KEY=%s\n' "$(tr -d '[:space:]' < "$keyfile")"; fi
}
exec docker run --rm -i --name "insiders-ingest-$name" --network "$net" --memory 3g --user root \
  --env-file <(env_stream) \
  -e NODE_OPTIONS=--max-old-space-size=2560 \
  -v /opt/baalvion/ingest-cache/formd:/tmp/baalvion-formd "${mounts[@]}" -w /app \
  --entrypoint sh "$image" -c 'apk add --no-cache -q curl >/dev/null && exec su app -s /bin/sh -c "node scripts/$0 $*"' "$script" "$@" </dev/null
