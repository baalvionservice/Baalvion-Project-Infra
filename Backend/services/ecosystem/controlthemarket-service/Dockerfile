# Monorepo-aware build for the pnpm workspace.
# BUILD CONTEXT MUST BE THE REPO ROOT:
#   docker build -f Backend/services/ecosystem/controlthemarket-service/Dockerfile -t controlthemarket-service .
FROM node:26.13-alpine AS base
RUN npm install -g corepack && corepack enable
WORKDIR /repo

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune controlthemarket-service --docker

FROM base AS installer
COPY .npmrc ./
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml ./pnpm-lock.yaml
# turbo prune drops root override snapshots from the pruned lockfile, so a frozen install fails.
RUN pnpm install --no-frozen-lockfile --filter controlthemarket-service...
COPY --from=pruner /repo/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
RUN pnpm --filter "controlthemarket-service^..." run --if-present build
RUN pnpm deploy --filter=controlthemarket-service --prod /out

FROM node:26.13-alpine AS final
# ffmpeg draws the video versions. The two font packages cover English and Hindi text.
# ffmpeg must be 9 or newer: 8.x puts Hindi vowel signs on the wrong letter. Only the
# Alpine "edge" repository has it so far.
ARG EDGE=https://dl-cdn.alpinelinux.org/alpine/edge
RUN apk add --no-cache dumb-init font-dejavu font-noto-devanagari \
    && apk add --no-cache --repository=$EDGE/main --repository=$EDGE/community 'ffmpeg>=9.1' \
    && addgroup -S app && adduser -S -u 10001 app -G app \
    && mkdir -p /data/media && chown app:app /data/media
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3120 CTM_MEDIA_DIR=/data/media \
    CTM_FONT_FILE=/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf \
    CTM_DEVANAGARI_FONT_FILE=/usr/share/fonts/noto/NotoSansDevanagari-Bold.ttf
WORKDIR /app
COPY --from=installer /out ./
EXPOSE 3120
USER app
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3120)+'/health',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "index.js"]
