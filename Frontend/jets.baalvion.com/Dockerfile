# Baalvion Jets (jets.baalvion.com). Standalone app (own lockfile, outside the root workspace).
# Repo-root context (CI):   docker build -f Frontend/jets.baalvion.com/Dockerfile .
# The repo-root context is the supported one; Dockerfile.dockerignore keeps it small.
FROM node:26.13-alpine AS base
RUN apk add --no-cache libc6-compat && npm install -g corepack && corepack enable
WORKDIR /app

ARG APP_DIR=Frontend/jets.baalvion.com

FROM base AS deps
ARG APP_DIR
COPY ${APP_DIR}/package.json ${APP_DIR}/pnpm-lock.yaml ${APP_DIR}/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
ARG APP_DIR
COPY --from=deps /app/node_modules ./node_modules
COPY ${APP_DIR}/ ./
ENV NEXT_TELEMETRY_DISABLED=1 STANDALONE=1
ARG NEXT_PUBLIC_SITE_URL=https://jets.baalvion.com
ARG NEXT_PUBLIC_GA_ID=
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID
RUN pnpm exec next build

FROM node:26.13-alpine AS runner
RUN apk add --no-cache libc6-compat
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3090 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Quote requests are saved here; mount a volume so they survive a redeploy.
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 3090
CMD ["node", "server.js"]
