# syntax=docker/dockerfile:1
# Contexto de build: raíz del repo (ver compose.yaml).

FROM node:24-slim AS base
RUN npm install -g pnpm@12.29.0
# El store vive dentro de node_modules: así coincide con el volumen de node_modules en desarrollo
# y pnpm no reinstala todo al arrancar.
ENV CI=true PNPM_CONFIG_STORE_DIR=/app/node_modules/.pnpm-store
WORKDIR /app
# Corre como "node" (uid 1000): lo que se genere en los volúmenes montados queda a nombre de tu usuario, no de root.
RUN chown node:node /app
USER node

FROM base AS deps
COPY --chown=node:node package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY --chown=node:node packages/kinship/package.json packages/kinship/
COPY --chown=node:node apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter "web..." && mkdir -p apps/web/.angular

# --- desarrollo: ng serve con recarga en caliente; /api se reenvía al contenedor del API
FROM deps AS dev
COPY --chown=node:node . .
ENV API_PROXY_TARGET=http://api:3000 NG_CLI_ANALYTICS=false
EXPOSE 4200
CMD ["sh", "-c", "pnpm --filter @familytree/kinship build && pnpm --filter web start"]

FROM deps AS build
COPY --chown=node:node packages/kinship packages/kinship
COPY --chown=node:node apps/web apps/web
RUN pnpm --filter @familytree/kinship build && pnpm --filter web build

# --- producción: archivos estáticos con nginx, que también reenvía /api al API
FROM nginx:1.29-alpine AS prod
COPY apps/web/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist/web/browser /usr/share/nginx/html
EXPOSE 80
