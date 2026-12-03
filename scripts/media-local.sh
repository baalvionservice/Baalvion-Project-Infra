#!/usr/bin/env bash
# Runs Baalvion Media on this computer with its own throwaway database and mail catcher.
#
#   scripts/media-local.sh up              start everything
#   scripts/media-local.sh staff <email>   make an account that has already signed up a super admin
#   scripts/media-local.sh down            stop everything (the local database is discarded)
#
# Needs Node 24+, pnpm 9, Docker and openssl. Nothing here talks to production.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/.media-local"
AUTH="$ROOT/Backend/services/identity/auth-service"
MEDIA="$ROOT/Backend/services/ecosystem/brand-connector-service"
PORTS="3101 3106 3035 3040"

psql_() { docker exec -i media-local-db psql -q -v ON_ERROR_STOP=1 -U postgres -d media_local "$@"; }

wait_for() {
  for _ in $(seq 1 180); do curl -fsS -o /dev/null "$1" 2>/dev/null && return 0; sleep 1; done
  echo "Did not start: $1 (see $STATE/*.log)" >&2
  return 1
}

stop_all() {
  for port in $PORTS; do
    pids="$(lsof -ti "tcp:$port" -sTCP:LISTEN 2>/dev/null || true)"
    [ -z "$pids" ] || kill $pids 2>/dev/null || true
  done
  docker rm -f media-local-db media-local-redis media-local-mail >/dev/null 2>&1 || true
}

case "${1:-}" in
  down)
    stop_all
    echo "Stopped."
    ;;

  staff)
    email="${2:?usage: scripts/media-local.sh staff <email>}"
    printf "update auth.team_members set role='super_admin' where user_id=(select id from auth.users where email=:'email');\n" |
      psql_ -v email="$email"
    echo "$email is now a super admin. Sign in again at http://localhost:3040"
    ;;

  up)
    for tool in node pnpm docker openssl curl lsof; do
      command -v "$tool" >/dev/null || { echo "Missing: $tool" >&2; exit 1; }
    done
    for port in $PORTS; do
      if lsof -ti "tcp:$port" -sTCP:LISTEN >/dev/null 2>&1; then
        echo "Port $port is already in use. Stop that program, or run: scripts/media-local.sh down" >&2
        exit 1
      fi
    done
    mkdir -p "$STATE/tls" "$STATE/uploads"
    cd "$ROOT"

    echo "1/5 Installing and building (a few minutes the first time)"
    filters=(--filter media.baalvion.com... --filter media-admin.baalvion.com... --filter brand-connector-service... --filter auth-service...)
    pnpm install --frozen-lockfile "${filters[@]}"
    pnpm --filter 'media.baalvion.com^...' --filter 'media-admin.baalvion.com^...' \
      --filter 'brand-connector-service^...' --filter 'auth-service^...' run build

    echo "2/5 Local keys"
    [ -f "$STATE/jwt.key" ] || openssl genrsa -out "$STATE/jwt.key" 2048 2>/dev/null
    openssl rsa -in "$STATE/jwt.key" -pubout -out "$STATE/jwt.pub" 2>/dev/null
    [ -f "$STATE/upload.key" ] || openssl rand -hex 32 >"$STATE/upload.key"
    [ -f "$STATE/tls/cert.pem" ] || openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj /CN=localhost \
      -keyout "$STATE/tls/key.pem" -out "$STATE/tls/cert.pem" 2>/dev/null
    chmod 644 "$STATE/tls/key.pem"

    echo "3/5 Database, cache and mail catcher"
    docker rm -f media-local-db media-local-redis media-local-mail >/dev/null 2>&1 || true
    docker run -d --name media-local-db -e POSTGRES_PASSWORD=local -e POSTGRES_DB=media_local -p 127.0.0.1:5499:5432 postgres:15-alpine >/dev/null
    docker run -d --name media-local-redis -p 127.0.0.1:6399:6379 redis:7-alpine >/dev/null
    docker run -d --name media-local-mail -v "$STATE/tls:/tls:ro" -e MP_SMTP_TLS_CERT=/tls/cert.pem -e MP_SMTP_TLS_KEY=/tls/key.pem \
      -e MP_SMTP_AUTH_ACCEPT_ANY=1 -p 127.0.0.1:2525:1025 -p 127.0.0.1:8025:8025 axllent/mailpit >/dev/null
    # Over TCP the database answers only once its first-start restart is over.
    for _ in $(seq 1 60); do docker exec media-local-db pg_isready -q -h 127.0.0.1 && break; sleep 1; done
    psql_ -c "create role baalvion_app login password 'local' superuser" >/dev/null
    for file in $(node -e "console.log(require('$AUTH/package.json').scripts.migrate.match(/migrations\/[\w.]+\.sql/g).join(' '))"); do
      psql_ <"$AUTH/$file" >/dev/null
    done
    for file in "$MEDIA"/migrations/*.sql; do psql_ <"$file" >/dev/null; done

    echo "4/5 Login and media services"
    export DB_HOST=127.0.0.1 DB_PORT=5499 DB_USER=baalvion_app DB_PASSWORD=local DB_NAME=media_local NODE_ENV=development
    export JWT_PUBLIC_KEY="$(cat "$STATE/jwt.pub")"
    # The local mail catcher uses a self-signed certificate.
    export NODE_TLS_REJECT_UNAUTHORIZED=0 SMTP_HOST=127.0.0.1 SMTP_PORT=2525
    (cd "$AUTH" && PORT=3101 JWT_PRIVATE_KEY="$(cat "$STATE/jwt.key")" REDIS_HOST=127.0.0.1 REDIS_PORT=6399 \
      MAIL_PROVIDER=smtp SMTP_USER= EMAIL_FROM=noreply@localhost.test EMAIL_REQUIRE_MX=false FRONTEND_URL=http://localhost:3035 \
      BRAND_HOST_OVERRIDES=localhost:3035=brand-connector FRONTEND_URL_BRAND_CONNECTOR=http://localhost:3035 \
      nohup node index.js >"$STATE/auth.log" 2>&1 &)
    (cd "$MEDIA" && PORT=3106 TRUST_PROXY_HOPS=2 AUTH_API_URL=http://127.0.0.1:3101/v1/auth STAFF_REQUIRE_MFA=false \
      MEDIA_EMAIL_SENDING=on MEDIA_EMAIL_FROM=media@localhost.test MEDIA_TEAM_EMAIL=team@localhost.test \
      MEDIA_SITE_URL=http://localhost:3035 MEDIA_UPLOAD_DIR="$STATE/uploads" MEDIA_UPLOAD_KEY="$(cat "$STATE/upload.key")" \
      nohup node index.js >"$STATE/media.log" 2>&1 &)
    wait_for http://127.0.0.1:3101/health
    wait_for http://127.0.0.1:3106/health

    echo "5/5 Website and admin panel"
    export AUTH_PROXY_TARGET=http://127.0.0.1:3101/v1/auth BRAND_API_URL=http://127.0.0.1:3106 NEXT_TELEMETRY_DISABLED=1
    unset NODE_ENV
    (cd "$ROOT/Frontend/media.baalvion.com" && nohup npx next dev -p 3035 >"$STATE/web.log" 2>&1 &)
    (cd "$ROOT/Frontend/media-admin.baalvion.com" && nohup npx next dev -p 3040 >"$STATE/admin.log" 2>&1 &)
    wait_for http://localhost:3035
    wait_for http://localhost:3040

    cat <<'DONE'

Ready.
  Website      http://localhost:3035
  Admin panel  http://localhost:3040
  Emails       http://localhost:8025

First admin: sign up on the website, then run  scripts/media-local.sh staff <that email>
DONE
    ;;

  *)
    sed -n '2,9p' "$0"
    exit 1
    ;;
esac
