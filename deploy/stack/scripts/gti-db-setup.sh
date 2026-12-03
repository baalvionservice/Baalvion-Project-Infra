#!/usr/bin/env bash
# Create and migrate the trade app's database schema ("gti") on the production box,
# then load its reference data. Safe to re-run: migrations and seeds are idempotent.
#
# Run ON THE BOX, from the stack directory, as the deploy user:
#   cd /opt/baalvion/stack && bash scripts/gti-db-setup.sh
#
# What it does, in order (it stops at the first failure):
#   1. Backs up the whole database to /opt/baalvion/backups (pg_dump, gzip, verified).
#   2. Runs `prisma migrate deploy` for the trade app into the "gti" schema, in a
#      throwaway container of the already-built baalvion-gti-web:local image.
#      Nothing is built on the box.
#   3. Loads reference data: countries (tax/tariff rates left out until verified),
#      restricted goods and compliance rules. The last two load only if the image
#      already contains their scripts (added to the Dockerfile in Dec 2026).
#   4. Prints a summary: tables in "gti" and the country knowledge base status.
#
# It does NOT restart or reconfigure any running container. After it succeeds, give
# app-gti-web its DATABASE_URL with the scoped redeploy in
# docs/operations/vps-health-and-safe-deploy-runbook.md §4 (snapshot → up -d --no-deps → diff).
#
# No secret is printed: the connection string is built in memory from .env and passed
# to the containers through the environment.
set -euo pipefail

STACK_DIR="${STACK_DIR:-/opt/baalvion/stack}"
BACKUP_DIR="${BACKUP_DIR:-/opt/baalvion/backups}"
IMAGE="${GTI_IMAGE:-baalvion-gti-web:local}"
NETWORK="${DOCKER_NETWORK:-baalvion_default}"
PG_CONTAINER="${PG_CONTAINER:-baalvion-postgres}"
PRISMA_VERSION="6.19.3"   # keep in step with the app's prisma devDependency
APP_DIR="Frontend/Global-Trade-Infrastructure-main"

cd "$STACK_DIR"
[ -f .env ] || { echo "No .env in $STACK_DIR" >&2; exit 1; }
# Read only the keys we need. The file is written for Docker Compose, not for a shell (it
# holds multi-line PEM keys), so it must never be sourced.
env_get() {
  grep -m1 -E "^$1=" .env | cut -d= -f2- | sed -E "s/^\"(.*)\"\$/\\1/; s/^'(.*)'\$/\\1/" || true
}
for k in DB_USER DB_PASSWORD DB_HOST DB_NAME DB_PORT; do
  printf -v "$k" '%s' "$(env_get "$k")"
done
for k in DB_USER DB_PASSWORD DB_HOST DB_NAME; do
  [ -n "${!k:-}" ] || { echo "$k is not set in .env" >&2; exit 1; }
done
if ! printf %s "$DB_PASSWORD" | grep -qE '^[A-Za-z0-9._~-]+$'; then
  echo "DB_PASSWORD has characters that need URL-encoding; refusing to build DATABASE_URL." >&2
  exit 1
fi
export DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT:-5432}/${DB_NAME}?schema=gti"

step() { printf '\n==> %s\n' "$*"; }

# A throwaway container of the trade app image, on the stack network, with DATABASE_URL.
in_image() {
  docker run --rm --network "$NETWORK" \
    -e DATABASE_URL -e HOME=/tmp -e npm_config_cache=/tmp/.npm -e NPM_CONFIG_UPDATE_NOTIFIER=false \
    "$@"
}

step "1/4 Backing up database '$DB_NAME'"
mkdir -p "$BACKUP_DIR"
backup="$BACKUP_DIR/pre-gti-setup-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
docker exec "$PG_CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip -9 > "$backup"
gzip -t "$backup"
[ "$(stat -c %s "$backup")" -gt 1024 ] || { echo "Backup looks empty: $backup" >&2; exit 1; }
echo "Backup written and verified: $backup ($(du -h "$backup" | cut -f1))"

step "2/4 Applying migrations to schema 'gti' (prisma $PRISMA_VERSION)"
in_image --entrypoint sh "$IMAGE" -c \
  "cd $APP_DIR && npx -y prisma@$PRISMA_VERSION migrate deploy && npx -y prisma@$PRISMA_VERSION migrate status"

step "3/4 Loading reference data"
in_image -e SEED_SKIP_POLICIES=1 --entrypoint node "$IMAGE" "$APP_DIR/scripts/seed-countries.cjs"
for seed in seed-restricted-goods seed-rules; do
  if docker run --rm --entrypoint sh "$IMAGE" -c "test -f $APP_DIR/scripts/$seed.cjs"; then
    in_image --entrypoint node "$IMAGE" "$APP_DIR/scripts/$seed.cjs"
  else
    echo "Skipping $seed: not in this image yet. Re-run this script after the next gti-web image is deployed."
  fi
done

step "4/4 Summary"
docker exec -i "$PG_CONTAINER" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At' <<'SQL'
select 'tables in gti: ' || count(*) from information_schema.tables where table_schema = 'gti';
select 'migrations applied: ' || count(*) from gti._prisma_migrations where finished_at is not null;
SQL
in_image --entrypoint node "$IMAGE" "$APP_DIR/scripts/gckb-status.cjs" || true

echo
echo "Done. Next: redeploy app-gti-web so it picks up DATABASE_URL (runbook §4), then check"
echo "  https://trade.baalvion.com/api/health"
