# Baalvion SEO console (seo-console.baalvion.com), Next 15 standalone image.
#
# Build context is the REPO ROOT, because this is a pnpm workspace member:
#
#   docker build -f Frontend/seo-console.baalvion.com/Dockerfile -t baalvion-seo-console:local .
#
# GATEWAY_ORIGIN is read per request, so set them when the container runs.
FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune seo-console.baalvion.com --docker

# --no-frozen-lockfile: turbo prune can drop override snapshots that a frozen install rejects.
FROM base AS builder
COPY .npmrc* ./
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile --ignore-scripts
ARG ADMIN_BASE_PATH=
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production BUILD_STANDALONE=1 ADMIN_BASE_PATH=$ADMIN_BASE_PATH
# Fixed into the pages when built: open sign-up, the central support desk widget, PayU's page.
ARG NEXT_PUBLIC_SIGNUP_OPEN=
ARG NEXT_PUBLIC_SUPPORT_WIDGET_URL=
ARG NEXT_PUBLIC_PAYU_ACTION_URL=
ARG NEXT_PUBLIC_PUBLIC_SITE=
ARG NEXT_PUBLIC_LEGAL_APPROVED=
ARG NEXT_PUBLIC_SITE_URL=
ENV NEXT_PUBLIC_SIGNUP_OPEN=$NEXT_PUBLIC_SIGNUP_OPEN NEXT_PUBLIC_SUPPORT_WIDGET_URL=$NEXT_PUBLIC_SUPPORT_WIDGET_URL NEXT_PUBLIC_PAYU_ACTION_URL=$NEXT_PUBLIC_PAYU_ACTION_URL NEXT_PUBLIC_PUBLIC_SITE=$NEXT_PUBLIC_PUBLIC_SITE NEXT_PUBLIC_LEGAL_APPROVED=$NEXT_PUBLIC_LEGAL_APPROVED NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
COPY --from=pruner /app/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
COPY Backend/tsconfig.base.json ./Backend/tsconfig.base.json
# --env-mode=loose, otherwise turbo withholds BUILD_STANDALONE and no standalone output exists.
RUN pnpm dlx turbo@2.10.4 run build --filter=seo-console.baalvion.com --env-mode=loose

FROM base AS runner
# Security fixes newer than the base image; npm is not needed to run the server.
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ARG ADMIN_BASE_PATH=
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3125 HOSTNAME=0.0.0.0 ADMIN_BASE_PATH=$ADMIN_BASE_PATH
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
WORKDIR /app
COPY --from=builder --chown=nextjs:nodejs /app/Frontend/seo-console.baalvion.com/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/Frontend/seo-console.baalvion.com/.next/static ./Frontend/seo-console.baalvion.com/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/Frontend/seo-console.baalvion.com/public ./Frontend/seo-console.baalvion.com/public
USER nextjs
EXPOSE 3125
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3125)+(process.env.ADMIN_BASE_PATH||'')+'/login',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "Frontend/seo-console.baalvion.com/server.js"]
