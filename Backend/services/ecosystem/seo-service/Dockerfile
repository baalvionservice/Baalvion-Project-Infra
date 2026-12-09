# Monorepo-aware build for the pnpm workspace.
# BUILD CONTEXT MUST BE THE REPO ROOT:
#   docker build -f Backend/services/ecosystem/seo-service/Dockerfile -t seo-service .
FROM node:26.13-alpine AS base
RUN npm install -g corepack && corepack enable
WORKDIR /repo

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune seo-service --docker

FROM base AS installer
COPY .npmrc ./
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml ./pnpm-lock.yaml
# turbo prune drops root override snapshots from the pruned lockfile, so a frozen install
# fails (ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY); --no-frozen lets pnpm repair it in-image.
RUN pnpm install --no-frozen-lockfile --filter seo-service...
COPY --from=pruner /repo/out/full/ ./
# Some workspace packages point their "exports" at dist/, which exists only after a build, and
# turbo prune does not carry the root tsconfig.base.json they extend. Only this service's own
# dependencies are built: the pruned tree also lists packages whose tools are not installed.
COPY tsconfig.base.json ./tsconfig.base.json
RUN pnpm --filter "seo-service^..." run --if-present build
RUN pnpm deploy --filter=seo-service --prod /out

FROM node:26.13-alpine AS final
RUN apk add --no-cache dumb-init python3 py3-pip \
    && addgroup -S app && adduser -S app -G app
ENV NODE_ENV=production
WORKDIR /app
COPY --from=installer /out ./
RUN python3 -m venv /opt/seo-venv && /opt/seo-venv/bin/pip install --no-cache-dir -r engine/requirements.txt
ENV SEO_PYTHON=/opt/seo-venv/bin/python
EXPOSE 3124
USER app
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3124)+'/health',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "index.js"]
