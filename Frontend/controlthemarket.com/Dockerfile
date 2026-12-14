# controlthemarket.com: Next 15 standalone image. BUILD CONTEXT MUST BE THE REPO ROOT:
#   docker build -f Frontend/controlthemarket.com/Dockerfile -t controlthemarket-web .
FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune controlthemarket-web --docker

FROM base AS installer
COPY .npmrc ./
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile
# next.config bakes the /api rewrite target and the public address at build time.
ARG CTM_API_URL=http://app-controlthemarket:3120
ARG SITE_URL=https://controlthemarket.com
ENV CTM_API_URL=$CTM_API_URL SITE_URL=$SITE_URL CTM_STANDALONE=true NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
COPY --from=pruner /app/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
RUN pnpm dlx turbo@2.10.4 run build --filter=controlthemarket-web --env-mode=loose

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3130 HOSTNAME=0.0.0.0 SITE_URL=https://controlthemarket.com
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app/Frontend/controlthemarket.com
COPY --from=installer --chown=app:app /app/Frontend/controlthemarket.com/.next/standalone /app
COPY --from=installer --chown=app:app /app/Frontend/controlthemarket.com/.next/static ./.next/static
COPY --from=installer --chown=app:app /app/Frontend/controlthemarket.com/public ./public
USER app
EXPOSE 3130
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:3130',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "server.js"]
