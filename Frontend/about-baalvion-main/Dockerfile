# about.baalvion.com — Next 15 standalone image (pnpm + Turborepo monorepo).
# Build context = REPO ROOT:  docker build -f Frontend/about-baalvion-main/Dockerfile -t about-web .
#
# This app is CMS-driven and reads the CMS public delivery API server-side at runtime,
# so it needs no NEXT_PUBLIC_* baked in beyond the public app URL. CMS_PUBLIC_URL /
# CMS_WEBSITE_SLUG are read at request time (server components), passed as runtime env.
FROM node:26-alpine AS base
# node:26-alpine dropped corepack from the base image; install it explicitly first
# (see Frontend/Imperialpedia-main/Dockerfile, fixed 2026-09-15 the same way).
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

# 1) Prune the monorepo to just this app + its workspace deps
FROM base AS pruner
COPY . .
RUN npx turbo prune about-baalvion-web --docker

# 2) Install pruned deps.
# --no-frozen-lockfile: the root pins a version-selector pnpm override and `turbo prune`
# drops the matching package snapshot from the pruned lockfile, so a frozen install fails
# (ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY). Non-frozen lets pnpm repair the gap in-image.
FROM base AS installer
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile

# 3) Build.
# about-web is CMS-driven and reads the CMS delivery API server-side at RUNTIME
# (CMS_PUBLIC_URL / CMS_WEBSITE_SLUG are plain runtime env, NOT baked). The only build-time
# value the client bundle needs is the public app URL.
ARG NEXT_PUBLIC_APP_URL
# Build inputs, not runtime: next.config resolves rewrites() at build time and bakes the
# destinations into routes-manifest.json, so setting these on the running container is a
# no-op. Unset, the config silently falls back to its hardcoded default.
ARG BUILD_STANDALONE
ENV BUILD_STANDALONE=$BUILD_STANDALONE
# CRITICAL: ARG alone is NOT visible to `next build`; re-export as ENV so it is inlined.
# BUILD_STANDALONE=1 enables `output: 'standalone'` (see next.config.ts) for the container
# image; it stays off for local `next build` so Windows/pm2 builds don't hit symlink EPERM.
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production \
    BUILD_STANDALONE=1 \
    NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
COPY --from=pruner /app/out/full/ ./
# turbo prune does not carry the root tsconfig.base.json, which every package tsconfig
# extends. Without it tsup's DTS step fails "Cannot find base config file" and takes the
# whole build with it. Latent until this app gained a workspace package that needs building
# — @baalvion/design did exactly that and broke the Amarise image on 2026-09-09.
# Backend/tsconfig.base.json is a SEPARATE file that @baalvion/design and @baalvion/company
# extend from instead — without it the build fails with "Cannot read file
# '/app/Backend/tsconfig.base.json'" (see Imperialpedia's Dockerfile, fixed 2026-09-15).
COPY tsconfig.base.json ./tsconfig.base.json
COPY Backend/tsconfig.base.json ./Backend/tsconfig.base.json
RUN pnpm turbo run build --filter=about-baalvion-web

# 4) Minimal runner (standalone server)
FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3020 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/about-baalvion-main/.next/standalone ./
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/about-baalvion-main/.next/static ./Frontend/about-baalvion-main/.next/static
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/about-baalvion-main/public ./Frontend/about-baalvion-main/public
USER nextjs
EXPOSE 3020
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3020),r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
# Standalone server entrypoint is nested under the app path in a monorepo build.
CMD ["node", "Frontend/about-baalvion-main/server.js"]
