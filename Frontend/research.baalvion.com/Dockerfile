# research.baalvion.com: Next 15 standalone image. Build context = repository root:
#   docker build -f Frontend/research.baalvion.com/Dockerfile .
# The public address. Pages are rendered per request, so the running image needs it as well as the build.
ARG SITE_URL=https://research.baalvion.com
FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune research.baalvion.com --docker

FROM base AS installer
COPY .npmrc* ./
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile
# next.config bakes rewrite targets and NEXT_PUBLIC_* at build time, so they are build arguments.
ARG BRAND_API_URL
ARG SITE_URL
ARG AUTH_PROXY_TARGET
ARG NEXT_PUBLIC_YOUTUBE_SIGNIN
ENV BRAND_API_URL=$BRAND_API_URL \
    SITE_URL=$SITE_URL \
    AUTH_PROXY_TARGET=$AUTH_PROXY_TARGET \
    NEXT_PUBLIC_YOUTUBE_SIGNIN=$NEXT_PUBLIC_YOUTUBE_SIGNIN
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
COPY --from=pruner /app/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
RUN pnpm dlx turbo@2.10.4 run build --filter=research.baalvion.com

FROM base AS runner
# Security fixes newer than the base image; npm is not needed to run the server.
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3045 HOSTNAME=0.0.0.0
ARG SITE_URL
ENV SITE_URL=$SITE_URL
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app/Frontend/research.baalvion.com
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/research.baalvion.com/.next/standalone /app
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/research.baalvion.com/.next/static ./.next/static
# Public files (includes the consent + analytics script).
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/research.baalvion.com/public ./public
USER nextjs
EXPOSE 3045
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:3045',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "server.js"]
