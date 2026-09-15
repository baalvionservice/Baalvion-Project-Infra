# Law Elite Network (lawelitenetwork.com) — Next 15 standalone image
# (pnpm + Turborepo monorepo). Depends on @baalvion/company, @baalvion/design,
# @baalvion/illustrations (workspace:*), so it CANNOT build standalone with npm
# against just this directory — it needs the monorepo's pnpm workspace to resolve
# those specifiers. Build context = REPO ROOT, same pattern as about-baalvion-main
# and Global-Trade-Infrastructure-main:
#
#   docker build -f Frontend/Law-Elite-Network-main/Dockerfile -t law-elite-web \
#     --build-arg NEXT_PUBLIC_API_BASE_URL=https://api.baalvion.com/api/v1/knowledge/law/v1 \
#     --build-arg NEXT_PUBLIC_APP_URL=https://lawelitenetwork.com \
#     --build-arg NEXT_PUBLIC_CMS_WEBSITE_SLUG=law-elite-network \
#     --build-arg NEXT_PUBLIC_ADSENSE_CLIENT=ca-pub-8968452296456450 \
#     .
FROM node:26-alpine AS base
# node:26-alpine dropped corepack from the base image; install it explicitly first
# (see Frontend/Imperialpedia-main/Dockerfile, fixed 2026-09-15 the same way).
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

# 1) Prune the monorepo to just this app + its workspace deps.
FROM base AS pruner
COPY . .
RUN npx turbo prune law-elite-network-web --docker

# 2) Install pruned deps.
# --no-frozen-lockfile: the root pins a version-selector pnpm override and `turbo prune`
# drops the matching package snapshot from the pruned lockfile, so a frozen install fails
# (ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY). Non-frozen lets pnpm repair the gap in-image.
FROM base AS installer
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile

# 3) Build. `pnpm run build` here runs generate:article-art (deterministic local raster
# generation, no network/API calls) then `next build`. All NEXT_PUBLIC_* are inlined at
# BUILD time — next.config's canonical-URL / rewrite logic bakes them into the bundle and
# routes-manifest.json, so setting them on the running container later is a no-op.
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_CMS_WEBSITE_SLUG
ARG NEXT_PUBLIC_ADSENSE_CLIENT
ARG NEXT_PUBLIC_GA_ID
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_CMS_WEBSITE_SLUG=$NEXT_PUBLIC_CMS_WEBSITE_SLUG \
    NEXT_PUBLIC_ADSENSE_CLIENT=$NEXT_PUBLIC_ADSENSE_CLIENT \
    NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID \
    NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
COPY --from=pruner /app/out/full/ ./
# turbo prune does not carry the root tsconfig.base.json, which every package tsconfig
# extends (see about-baalvion-main/Dockerfile — same latent failure mode). Backend/
# tsconfig.base.json is a SEPARATE file that @baalvion/design, @baalvion/company and
# @baalvion/illustrations extend from instead — without it the build fails with
# "Cannot read file '/app/Backend/tsconfig.base.json'" (see Imperialpedia's Dockerfile,
# fixed 2026-09-15 the same way).
COPY tsconfig.base.json ./tsconfig.base.json
COPY Backend/tsconfig.base.json ./Backend/tsconfig.base.json
RUN pnpm turbo run build --filter=law-elite-network-web

# 4) Minimal runner (standalone server)
FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=9002 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/Law-Elite-Network-main/.next/standalone ./
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/Law-Elite-Network-main/.next/static ./Frontend/Law-Elite-Network-main/.next/static
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/Law-Elite-Network-main/public ./Frontend/Law-Elite-Network-main/public
USER nextjs
EXPOSE 9002
# AUTH_SERVICE_URL and CMS_PUBLIC_URL (server-only) are REQUIRED at run time —
# src/lib/env.ts's requireServerEnv() throws for AUTH_SERVICE_URL if unset, which
# 500s every POST /api/auth/refresh. Set them in the compose service, not here.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||9002),r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
# Standalone server entrypoint is nested under the app path in a monorepo build.
CMD ["node", "Frontend/Law-Elite-Network-main/server.js"]
