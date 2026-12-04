# baal.baalvion.com: stock nginx with Alpine security fixes applied. The site files and
# nginx config are mounted by docker-compose.baal.yml, so this image holds no content.
#   docker build -t baalvion-baal-web:local deploy/stack/baal-web
FROM nginx:1.31-alpine
RUN apk upgrade --no-cache
