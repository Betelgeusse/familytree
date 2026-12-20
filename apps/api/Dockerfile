# syntax=docker/dockerfile:1
# Contexto de build: raíz del repo (ver compose.yaml).

FROM node:24-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@12.29.0
# El store vive dentro de node_modules: así coincide con el volumen de node_modules en desarrollo
# y pnpm no reinstala todo al arrancar.
ENV CI=true PNPM_CONFIG_STORE_DIR=/app/node_modules/.pnpm-store
WORKDIR /app
# Corre como "node" (uid 1000): lo que se genere en los volúmenes montados queda a nombre de tu usuario, no de root.
RUN chown node:node /app
USER node

# --- dependencias (se cachean mientras no cambien los package.json / lockfile)
FROM base AS deps
COPY --chown=node:node package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY --chown=node:node packages/kinship/package.json packages/kinship/
COPY --chown=node:node apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY --chown=node:node apps/api/prisma apps/api/prisma
RUN pnpm install --frozen-lockfile --filter "api..."

# --- desarrollo: el código se monta como volumen, con recarga en caliente
FROM deps AS dev
ENV NODE_ENV=development
COPY --chown=node:node . .
EXPOSE 3000
CMD ["sh", "apps/api/docker/dev-entrypoint.sh"]

# --- build de producción
FROM deps AS build
COPY --chown=node:node packages/kinship packages/kinship
COPY --chown=node:node apps/api apps/api
RUN pnpm --filter @familytree/kinship build \
  && pnpm --filter api build \
  && pnpm --filter api deploy --prod --legacy /home/node/out \
  && cp -r apps/api/dist apps/api/prisma apps/api/prisma.config.ts /home/node/out/

# --- imagen final, solo lo necesario para correr
FROM node:24-slim AS prod
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /home/node/out .
USER node
EXPOSE 3000
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node dist/main.js"]
