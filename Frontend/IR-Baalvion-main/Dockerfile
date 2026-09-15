# IR-Baalvion (ir.baalvion.com) — Next 15 standalone image
# (pnpm + Turborepo monorepo). Depends on @baalvion/auth-sdk, @baalvion/company,
# @baalvion/design (workspace:*), so it must build via `turbo prune` from the repo root —
# same pattern as about-baalvion-main / Frontend/Imperialpedia-main.
#
#   docker build -f Frontend/IR-Baalvion-main/Dockerfile -t ir-baalvion-web \
#     --build-arg NEXT_PUBLIC_APP_URL=https://ir.baalvion.com \
#     --build-arg NEXT_PUBLIC_AUTH_BFF_PATH=/auth-bff \
#     --build-arg NEXT_PUBLIC_CMS_WEBSITE_ID=7bced69e-a861-4530-9660-e0ddb955d72b \
#     --build-arg AUTH_PROXY_TARGET=http://app-identity:3026 \
#     .
FROM node:26-alpine AS base
# node:26-alpine dropped corepack from the base image; install it explicitly first
# (see Frontend/Imperialpedia-main/Dockerfile, fixed 2026-09-15 the same way).
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

# 1) Prune the monorepo to just this app + its workspace deps.
FROM base AS pruner
COPY . .
RUN npx turbo prune ir-baalvion-web --docker

# 2) Install pruned deps.
# --no-frozen-lockfile: the root pins a version-selector pnpm override and `turbo prune`
# drops the matching package snapshot from the pruned lockfile, so a frozen install fails
# (ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY). Non-frozen lets pnpm repair the gap in-image.
FROM base AS installer
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile

# 3) Build. NEXT_PUBLIC_* are inlined at BUILD time. AUTH_PROXY_TARGET is also a build
# input, not a runtime one — next.config.ts's rewrites() resolves it at build time and
# bakes the destination into routes-manifest.json (see the same class of bug documented
# for GATEWAY_PROXY_TARGET in Frontend/Global-Trade-Infrastructure-main/Dockerfile: unset,
# the fallback goes through the public gateway rather than the internal docker network).
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_AUTH_BFF_PATH
ARG NEXT_PUBLIC_AUTH_URL
ARG NEXT_PUBLIC_CMS_URL
ARG NEXT_PUBLIC_CMS_WEBSITE_ID
ARG NEXT_PUBLIC_CORPORATE_URL
ARG NEXT_PUBLIC_REFRESH_COOKIE_NAME
ARG AUTH_PROXY_TARGET
ARG BUILD_STANDALONE
ENV BUILD_STANDALONE=$BUILD_STANDALONE
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_AUTH_BFF_PATH=$NEXT_PUBLIC_AUTH_BFF_PATH \
    NEXT_PUBLIC_AUTH_URL=$NEXT_PUBLIC_AUTH_URL \
    NEXT_PUBLIC_CMS_URL=$NEXT_PUBLIC_CMS_URL \
    NEXT_PUBLIC_CMS_WEBSITE_ID=$NEXT_PUBLIC_CMS_WEBSITE_ID \
    NEXT_PUBLIC_CORPORATE_URL=$NEXT_PUBLIC_CORPORATE_URL \
    NEXT_PUBLIC_REFRESH_COOKIE_NAME=$NEXT_PUBLIC_REFRESH_COOKIE_NAME \
    AUTH_PROXY_TARGET=$AUTH_PROXY_TARGET \
    NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
COPY --from=pruner /app/out/full/ ./
# turbo prune does not carry the root tsconfig.base.json, which every package tsconfig
# extends. Backend/tsconfig.base.json is a SEPARATE file that @baalvion/design and
# @baalvion/company extend from instead (see Imperialpedia's Dockerfile, fixed 2026-09-15).
COPY tsconfig.base.json ./tsconfig.base.json
COPY Backend/tsconfig.base.json ./Backend/tsconfig.base.json
RUN pnpm turbo run build --filter=ir-baalvion-web

# 4) Minimal runner (standalone server)
FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3027 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/IR-Baalvion-main/.next/standalone ./
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/IR-Baalvion-main/.next/static ./Frontend/IR-Baalvion-main/.next/static
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/IR-Baalvion-main/public ./Frontend/IR-Baalvion-main/public
USER nextjs
EXPOSE 3027
# IR_SERVICE_URL, MARKETPLACE_SERVICE_URL, CMS_PUBLIC_URL, CMS_WEBSITE_SLUG,
# IR_INVEST_INVITES (server-only) are runtime env — set them in the compose service.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3027),r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
# Standalone server entrypoint is nested under the app path in a monorepo build.
CMD ["node", "Frontend/IR-Baalvion-main/server.js"]
