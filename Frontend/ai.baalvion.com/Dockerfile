# Baalvion AI (ai.baalvion.com) — Next 15 standalone image.
#
# Build context = REPO ROOT, because this is a pnpm workspace member and turbo prune has to
# see the root lockfile:
#
#   docker build -f Frontend/ai.baalvion.com/Dockerfile -t baalvion-ai-web:local \
#     --build-arg SITE_URL=https://ai.baalvion.com --build-arg MEDIA_ORIGINS=https://<bucket-origin> .
#
# SITE_URL is a BUILD arg, not a runtime one, and that is deliberate. Marketing pages are
# prerendered, so their canonical URL, Open Graph URL and JSON-LD are written into the HTML
# here. next.config.ts refuses a production build without it rather than silently publishing
# a site whose every canonical points at localhost.
#
# GATEWAY_ORIGIN is the opposite: server-side only, read per request, so it stays a runtime
# variable and points at the gateway over the docker network — no TLS handshake, no trip out
# to the public internet and back.
FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

# 1) Prune the monorepo down to this app and the workspace packages it actually uses.
FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune ai.baalvion.com --docker

# 2) Install the pruned dependency set.
#    --no-frozen-lockfile: turbo prune can drop catalog/override snapshots that a frozen
#    install then rejects. The lockfile is still the input; only the strictness relaxes.
FROM base AS installer
COPY .npmrc* ./
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile --ignore-scripts

# 3) Build.
ARG SITE_URL=https://ai.baalvion.com
# Storage/CDN origins for the media CSP; headers() is evaluated at build time.
ARG MEDIA_ORIGINS=""
# Shown in the developer documentation, and built into the pages.
ARG NEXT_PUBLIC_API_PUBLIC_BASE=https://api.ai.baalvion.com/api/v1
# A line shown on every page while parts are not connected. Empty shows nothing.
ARG NEXT_PUBLIC_LAUNCH_NOTICE=""
# 1 once the sign-in service with Google support is released.
ARG NEXT_PUBLIC_GOOGLE_SIGNIN=""
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production BUILD_STANDALONE=1
ENV SITE_URL=${SITE_URL} NEXT_PUBLIC_SITE_URL=${SITE_URL} MEDIA_ORIGINS=${MEDIA_ORIGINS}
ENV NEXT_PUBLIC_API_PUBLIC_BASE=${NEXT_PUBLIC_API_PUBLIC_BASE} NEXT_PUBLIC_LAUNCH_NOTICE=${NEXT_PUBLIC_LAUNCH_NOTICE} NEXT_PUBLIC_GOOGLE_SIGNIN=${NEXT_PUBLIC_GOOGLE_SIGNIN}
COPY --from=pruner /app/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
COPY Backend/tsconfig.base.json ./Backend/tsconfig.base.json
# --env-mode=loose: turbo 2.x filters the task environment to what turbo.json declares, and
# BUILD_STANDALONE is not declared there. Strictly filtered, it never reaches next.config.ts,
# `output: 'standalone'` silently does not apply, and the build succeeds while producing no
# .next/standalone at all — the runner stage then fails on a missing COPY, several minutes
# later, with an error that says nothing about environment. Loose mode is scoped to this
# build; it changes no shared turbo config.
#
# NEXT_PUBLIC_* is exempt from that filtering, which is why the SITE_URL guard passed while
# BUILD_STANDALONE was being dropped.
RUN pnpm dlx turbo@2.10.4 run build --filter=ai.baalvion.com --env-mode=loose

# 4) Minimal runner.
FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3113 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/ai.baalvion.com/.next/standalone ./
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/ai.baalvion.com/.next/static ./Frontend/ai.baalvion.com/.next/static
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/ai.baalvion.com/public ./Frontend/ai.baalvion.com/public
USER nextjs
EXPOSE 3113
# The app has no /api/health route, so the healthcheck asks for the home page. <500 is the
# right bar: it proves the server renders, and does not fail the container on a 404.
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3113)+'/',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "Frontend/ai.baalvion.com/server.js"]
