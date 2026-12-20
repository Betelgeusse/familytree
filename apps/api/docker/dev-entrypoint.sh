#!/bin/sh
set -e
cd /app
pnpm --filter @familytree/kinship build
cd apps/api
pnpm exec prisma generate
pnpm exec prisma migrate deploy
exec pnpm start:dev
