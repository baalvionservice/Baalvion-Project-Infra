# Multi-stage build for the shared auth surface (Next.js standalone output).
# Built from the repo ROOT so the pnpm workspace lockfile is available.
FROM node:26.13-alpine AS base
RUN npm install -g corepack && corepack enable
WORKDIR /app

# Install workspace deps for auth-baalvion AND build in ONE stage, so the package's node_modules
# (which holds the `next` bin) is present for `pnpm build`. auth-baalvion has no @baalvion/*
# workspace deps, so the full lockfile + its own manifest is enough for a frozen install.
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY Frontend/auth.baalvion.com/package.json Frontend/auth.baalvion.com/package.json
# auth-baalvion DOES have a @baalvion/* workspace dep now — @baalvion/design, which it imports
# as `@baalvion/design/base.css`. Its manifest must be present for the filtered install to
# resolve the workspace link, and its source must be copied and BUILT, because the package's
# "exports" point at dist/ which only exists after tsup runs. Without this the image builds
# until webpack, then fails `Can't resolve '@baalvion/design/base.css'`.
COPY Backend/packages/design/package.json Backend/packages/design/package.json
RUN pnpm install --filter auth.baalvion.com... --frozen-lockfile
COPY Backend/packages/design ./Backend/packages/design
COPY tsconfig.base.json ./tsconfig.base.json
RUN pnpm --filter @baalvion/design run build
COPY Frontend/auth.baalvion.com ./Frontend/auth.baalvion.com
# NEXT_PUBLIC_* are inlined into the client bundle at build time, so they must be present as ENV
# for `pnpm build`. The Turnstile SITE key is public (safe to bake); the SECRET key lives only on
# auth-service. Empty defaults keep dev/CI image builds runnable (the captcha widget just doesn't
# render, and the server-side check is skipped when its secret is unset).
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=""
ARG NEXT_PUBLIC_ALLOWED_RETURN_HOSTS=""
# AUTH_SERVICE_URL is server-only (no NEXT_PUBLIC_ prefix) but next.config.ts's rewrites()
# destination still gets resolved and baked into .next/required-server-files.json at BUILD time
# for `output: 'standalone'` — the standalone server.js reads that snapshot, it does NOT
# re-evaluate next.config.ts at runtime. So a docker-compose `environment:` override at container
# start has NO effect on it; this must be set here, at build time, to the real value.
ARG AUTH_SERVICE_URL="http://localhost:3001"
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_ALLOWED_RETURN_HOSTS=$NEXT_PUBLIC_ALLOWED_RETURN_HOSTS
ENV AUTH_SERVICE_URL=$AUTH_SERVICE_URL
WORKDIR /app/Frontend/auth.baalvion.com
RUN pnpm build

# Minimal runner. Next's standalone output preserves the monorepo path, so root the app at /app:
# server.js is emitted at /app/Frontend/auth.baalvion.com/server.js.
FROM base AS runner
# Security fixes newer than the base image; npm is not needed to run the server.
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ENV NODE_ENV=production PORT=3055 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build /app/Frontend/auth.baalvion.com/.next/standalone ./
COPY --from=build /app/Frontend/auth.baalvion.com/.next/static ./Frontend/auth.baalvion.com/.next/static
EXPOSE 3055
CMD ["node", "Frontend/auth.baalvion.com/server.js"]
