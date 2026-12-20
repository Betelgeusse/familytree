# Family Tree

Árbol genealógico colaborativo en 3D para reunir a la familia: cada familiar se registra en su lugar del árbol (con preguntas de verificación) y confirma su asistencia a la reunión.

Especificación: [docs/SPEC.md](docs/SPEC.md)

## Desarrollo

Todo corre en Docker: solo necesitas Docker con Compose.

```bash
cp .env.example .env              # y pon un JWT_SECRET: openssl rand -base64 48
docker compose up --build         # o: pnpm dev
```

| Servicio | URL | Notas |
|---|---|---|
| web (Angular) | http://localhost:4200 | Recarga en caliente. `/api` se reenvía al API. |
| api (NestJS) | http://localhost:3000/api | Recarga en caliente. Aplica las migraciones al arrancar. |
| db (PostgreSQL 18) | `localhost:5433` | Para conectarte con un cliente SQL (`DB_PORT` en `.env`). |

Con `DEV_LOGIN=true` la pantalla de login muestra **"Entrar sin Google"** para probar sin credenciales.

Comandos útiles:

```bash
pnpm test:docker                                   # todos los tests, dentro de los contenedores
docker compose exec api sh -c "cd apps/api && pnpm exec prisma migrate dev --name <cambio>"   # nueva migración
docker compose up --build -V                       # tras cambiar dependencias (recrea node_modules)
docker compose restart api                         # tras cambiar packages/kinship
docker compose down -v                             # borra también la base de datos local
```

### Login con Google

1. En [Google Cloud Console → Credenciales](https://console.cloud.google.com/apis/credentials) crea un **ID de cliente OAuth** (aplicación web).
2. URI de redirección autorizada: `http://localhost:4200/api/auth/google/callback` (en producción, `${API_URL}/api/auth/google/callback`).
3. Pon `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en `.env` y reinicia: `docker compose up -d api`.

### Producción

```bash
docker compose -f compose.prod.yaml up --build -d   # http://localhost:8080 (WEB_PORT)
```

Imágenes multi-etapa: el API corre como usuario sin privilegios y aplica `prisma migrate deploy` al arrancar; la web se sirve con nginx, que también reenvía `/api`, así que la cookie de sesión es del mismo origen. `DEV_LOGIN` siempre está apagado en producción.

## Estructura

```
apps/api/           # NestJS 12 + Prisma 7 (PostgreSQL). Auth: Google OAuth + JWT en cookie httpOnly
apps/web/           # Angular 22 (zoneless) + Tailwind 4
packages/kinship/   # motor genealógico puro: generaciones, ramas, parentescos en español,
                    # detección de posición y preguntas de verificación (SPEC §4–5)
docs/SPEC.md        # especificación del producto
```
