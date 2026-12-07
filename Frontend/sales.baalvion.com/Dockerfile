# Baalvion Sales (sales.baalvion.com), Next 15 standalone image.
#
# Build context is the REPO ROOT, because this is a pnpm workspace member:
#
#   docker build -f Frontend/sales.baalvion.com/Dockerfile -t baalvion-sales-web:local .
#
# GATEWAY_ORIGIN is read per request, so set it when the container runs.
FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune sales.baalvion.com --docker

# --no-frozen-lockfile: turbo prune can drop override snapshots that a frozen install rejects.
FROM base AS builder
COPY .npmrc* ./
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile --ignore-scripts
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production BUILD_STANDALONE=1
COPY --from=pruner /app/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
COPY Backend/tsconfig.base.json ./Backend/tsconfig.base.json
# --env-mode=loose, otherwise turbo withholds BUILD_STANDALONE and no standalone output exists.
RUN pnpm dlx turbo@2.10.4 run build --filter=sales.baalvion.com --env-mode=loose

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3121 HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app
COPY --from=builder --chown=nextjs:nodejs /app/Frontend/sales.baalvion.com/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/Frontend/sales.baalvion.com/.next/static ./Frontend/sales.baalvion.com/.next/static
# Public files (includes the consent + analytics script).
COPY --from=builder --chown=nextjs:nodejs /app/Frontend/sales.baalvion.com/public ./Frontend/sales.baalvion.com/public
USER nextjs
EXPOSE 3121
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3121)+'/login',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "Frontend/sales.baalvion.com/server.js"]
