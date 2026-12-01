# media.baalvion.com: Next 15 standalone image. Build context = repository root:
#   docker build -f Frontend/media.baalvion.com/Dockerfile .
FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune media.baalvion.com --docker

FROM base AS installer
COPY .npmrc* ./
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile
# next.config bakes rewrite targets and NEXT_PUBLIC_* at build time, so they are build arguments.
ARG BRAND_API_URL
ARG AUTH_PROXY_TARGET
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SHARED_AUTH_URL
ARG NEXT_PUBLIC_GA_ID
ENV BRAND_API_URL=$BRAND_API_URL \
    AUTH_PROXY_TARGET=$AUTH_PROXY_TARGET \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SHARED_AUTH_URL=$NEXT_PUBLIC_SHARED_AUTH_URL \
    NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
COPY --from=pruner /app/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
RUN pnpm dlx turbo@2.10.4 run build --filter=media.baalvion.com

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3035 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app/Frontend/media.baalvion.com
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/media.baalvion.com/.next/standalone /app
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/media.baalvion.com/.next/static ./.next/static
COPY --from=installer --chown=nextjs:nodejs /app/Frontend/media.baalvion.com/public ./public
USER nextjs
EXPOSE 3035
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:3035',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "server.js"]
