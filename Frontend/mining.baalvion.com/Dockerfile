FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app
FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune mining.baalvion.com --docker
FROM base AS app
COPY .npmrc* ./
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --no-frozen-lockfile --ignore-scripts
COPY --from=pruner /app/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
COPY Backend/tsconfig.base.json ./Backend/tsconfig.base.json
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_MINING_API_URL
ARG NEXT_PUBLIC_AUTH_URL
ARG AUTH_PROXY_TARGET
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL NEXT_PUBLIC_MINING_API_URL=$NEXT_PUBLIC_MINING_API_URL NEXT_PUBLIC_AUTH_URL=$NEXT_PUBLIC_AUTH_URL AUTH_PROXY_TARGET=$AUTH_PROXY_TARGET
RUN pnpm dlx turbo@2.10.4 run build --filter=mining.baalvion.com --env-mode=loose
# A fresh base for the runtime, so the package manager and its bundled libraries are not shipped.
FROM node:26.13-alpine AS runner
RUN apk add --no-cache libc6-compat
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=app /app /app
WORKDIR /app/Frontend/mining.baalvion.com
RUN chown -R node:node .next
USER node
EXPOSE 3028
CMD ["node_modules/.bin/next", "start", "-p", "3028", "-H", "0.0.0.0"]
