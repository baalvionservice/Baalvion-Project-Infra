# community.marketunderworld.com — Next 15 standalone image for the Hostinger box.
#
# The same app also deploys to Cloudflare Workers via OpenNext (wrangler.jsonc, `cf:deploy`).
# This image is the self-hosted alternative: NEXT_OUTPUT_STANDALONE=1 switches next.config to
# `output: 'standalone'`, which the Cloudflare build never sets.
#
# Build context = REPO ROOT:
#   docker build -f Frontend/community.marketunderworld.com/Dockerfile -t community-web .
#
# Runtime config (server-only upstream URLs + secrets) is passed as container env — see
# .env.example. Only AUTH_PROXY_TARGET is a build input (next.config rewrites are baked
# into routes-manifest.json at build time).
FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

# 1) Prune the monorepo to just this app + its workspace deps.
FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune community.marketunderworld.com --docker

# 2) Install the pruned deps. --no-frozen-lockfile: turbo prune can drop catalog/override
#    snapshots from the pruned lockfile, which a frozen install rejects.
FROM base AS installer
COPY .npmrc* ./
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile

# 3) Build. NEXT_PUBLIC_GA_ID comes from the committed .env.production.
ARG NEXT_PUBLIC_APP_URL=https://community.marketunderworld.com
ARG NEXT_PUBLIC_SITE_URL=https://community.marketunderworld.com
ARG NEXT_PUBLIC_REALTIME_WS_URL=
ARG NEXT_PUBLIC_AI_ASSISTANT=
ARG AUTH_PROXY_TARGET=https://api.baalvion.com/api/v1/identity/auth/v1
# ARG alone is not visible to `next build` — re-export as ENV.
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_REALTIME_WS_URL=$NEXT_PUBLIC_REALTIME_WS_URL \
    NEXT_PUBLIC_AI_ASSISTANT=$NEXT_PUBLIC_AI_ASSISTANT \
    AUTH_PROXY_TARGET=$AUTH_PROXY_TARGET \
    NEXT_OUTPUT_STANDALONE=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production
COPY --from=pruner /app/out/full/ ./
# Shared tsconfig chain is not part of the pruned output → copy it for the TS build.
COPY tsconfig.base.json ./tsconfig.base.json
COPY Backend/tsconfig.base.json ./Backend/tsconfig.base.json
RUN pnpm dlx turbo@2.10.4 run build --filter=community.marketunderworld.com

# 4) Minimal runner (Next standalone server).
FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app/Frontend/community.marketunderworld.com
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/community.marketunderworld.com/.next/standalone /app
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/community.marketunderworld.com/.next/static ./.next/static
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/community.marketunderworld.com/public ./public
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3000),r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "server.js"]
