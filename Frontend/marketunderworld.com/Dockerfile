# Static build of the Insiders directory SPA, served by nginx.
#
# BUILD CONTEXT MUST BE THE REPO ROOT:
#   docker build -f "Frontend/marketunderworld.com/Dockerfile" -t baalvion-insiders-web:local .
#
# No NEXT_PUBLIC/VITE build args are passed on purpose. The app's two API bases both default
# to same-origin paths (/insiders-api, /auth-bff) which Caddy resolves to app-insiders on this
# box, so there is nothing to bake in — and nothing to get silently wrong the way a bare ARG
# does when it has no matching ENV.
FROM node:26.13-alpine AS base
RUN npm install -g corepack && corepack enable
WORKDIR /repo

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.10.4 prune marketunderworld.com --docker

FROM base AS builder
COPY .npmrc ./
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml ./pnpm-lock.yaml
# turbo prune drops the root uuid@11 override snapshot from the pruned lockfile, so a frozen
# install fails (ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY); --no-frozen lets pnpm repair it here.
RUN pnpm install --no-frozen-lockfile --filter marketunderworld.com...
COPY --from=pruner /repo/out/full/ ./
RUN pnpm --filter marketunderworld.com build

FROM nginx:1.31-alpine AS final
# Pick up Alpine security fixes that are newer than the base image.
RUN apk upgrade --no-cache
# SPA fallback for the app's own routes. Any other path still gets index.html, so the app can
# draw its "page not found" screen, but with a real 404 status. Keep the list in step with App.tsx. Assets keep a long immutable cache (Vite content-hashes
# their filenames); index.html must not, or a deploy would not be picked up.
RUN printf '%s\n' \
  'server {' \
  '  listen 8080;' \
  '  root /usr/share/nginx/html;' \
  '  index index.html;' \
  '  location /assets/ { expires 1y; add_header Cache-Control "public, immutable"; try_files $uri =404; }' \
  '  location = /index.html { add_header Cache-Control "no-cache"; }' \
  '  location ~ ^/(auth|reset-password|dashboard|forums|marketplace|profile|elite|checkout|leaderboard|admin|apply|membership|onboarding|connections|pipeline|deals|directory|people|search|guides|find-investors|investors|founders|members|protocol)(/|$) { try_files /index.html =404; }' \
  '  location = / { try_files /index.html =404; }' \
  '  location / { try_files $uri =404; }' \
  '  error_page 404 /index.html;' \
  '}' > /etc/nginx/conf.d/default.conf \
  && rm -rf /usr/share/nginx/html/*
# JSON-array form is required: the source path contains spaces, and the shell form treats
# them as argument separators no matter how they are quoted.
COPY --from=builder ["/repo/Frontend/marketunderworld.com/dist", "/usr/share/nginx/html"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/index.html >/dev/null 2>&1 || exit 1
