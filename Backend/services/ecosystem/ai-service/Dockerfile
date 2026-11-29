# Monorepo-aware build for the pnpm workspace.
# BUILD CONTEXT MUST BE THE REPO ROOT:
#   docker build -f Backend/services/ecosystem/ai-service/Dockerfile -t ai-service .
FROM node:26.13-alpine AS base
RUN npm install -g corepack && corepack enable
WORKDIR /repo

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune ai-service --docker

FROM base AS installer
COPY .npmrc ./
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml ./pnpm-lock.yaml
# turbo prune drops root override snapshots from the pruned lockfile, so a frozen install
# fails (ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY); --no-frozen lets pnpm repair it in-image.
RUN pnpm install --no-frozen-lockfile --filter ai-service...
COPY --from=pruner /repo/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
RUN pnpm -r --filter "./Backend/packages/*" run build
RUN pnpm deploy --filter=ai-service --prod /out

FROM node:26.13-alpine AS final
RUN apk add --no-cache dumb-init \
    && addgroup -S app && adduser -S app -G app
ENV NODE_ENV=production
WORKDIR /app
COPY --from=installer /out ./
EXPOSE 3112
USER app
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3112)+'/health',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "index.js"]
# The worker uses the same image: docker run ... ai-service node worker.js
