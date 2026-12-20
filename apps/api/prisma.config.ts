import { defineConfig } from 'prisma/config';

// Las variables de entorno llegan desde docker compose (ver /compose.yaml y /.env).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
