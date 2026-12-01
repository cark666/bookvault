# 07 — Comandos y manual

## Instalación y verificación

| Comando | Qué hace |
| --- | --- |
| `pnpm install` | instala y enlaza los paquetes del workspace |
| `pnpm test` | tests de todos los paquetes |
| `pnpm check` | typecheck + lint de cada paquete + lint raíz |
| `pnpm format` | formatea con Prettier |
| `pnpm format:check` | comprueba formato sin escribir |
| `pnpm build` | compila todos los paquetes |

## Por paquete

```bash
pnpm --filter @bookvault/shared test
pnpm --filter @bookvault/api test
pnpm --filter @bookvault/api typecheck
pnpm --filter @bookvault/api lint
pnpm --filter @bookvault/api build
pnpm --filter @bookvault/api dev      # requiere Mongo y .env (T7)
```

## Docker

```bash
docker compose up -d
docker compose ps
docker compose logs -f mongo
docker compose restart mongo
docker compose down            # para y borra el contenedor; el volumen persiste
docker compose down -v         # ¡ojo! borra también el volumen y los datos
```

Comprobar salud del contenedor:

```bash
docker inspect -f "{{.State.Health.Status}}" bookvault-mongo
```

Si `docker` no se reconoce o falla la credencial:

```powershell
$env:PATH = "C:\Program Files\Docker\Docker\resources\bin;" + $env:PATH
```

## API

```bash
curl http://localhost:4000/health
# {"status":"ok","db":"up"}
```

| Ruta | Cuándo | Qué devuelve |
| --- | --- | --- |
| `GET /health` | siempre | 200 sano / 503 degradado |
| `POST /api/isbn/validate` | al enviar el formulario | validación ISBN: `verified`, `mismatch`, `not_found`, `no_isbn` o `invalid_isbn` |
| `GET /api/discovery/search` | al pulsar Buscar en `/discover` | búsqueda externa por `q`, `by` (`title`, `author`, `isbn`), `page` y `limit`; mezcla OL+GB, `truncated`, `degraded`, `alreadyInLibrary` |
| `POST /api/books` | alta | `201 { data }`; `400`, `409` o `503` si falla la validación |
| `GET /api/books` | listado | `200 { data, meta }`; admite `page`, `limit`, `q`, `status` y `sort` |
| `GET /api/books/:id` | ficha | `200 { data }` o `404 book_not_found` |
| `PATCH /api/books/:id` | edición parcial | `200 { data }`; `null` vacía un opcional |
| `DELETE /api/books/:id` | borrado permanente | `204` sin cuerpo |
| `GET /openapi.json` | development y test | documento OpenAPI 3.1 |
| `GET /docs/` | development y test | Swagger UI |

En producción (`NODE_ENV=production`) `/docs` y `/openapi.json` devuelven 404.

El script `dev` no carga `apps/api/.env`: exporta las variables o carga el archivo antes de arrancar.
En Windows, si `pnpm test` falla por memoria de `mongodb-memory-server` al ejecutar paquetes en
paralelo, usa `pnpm -r --workspace-concurrency=1 test`.

## Variables de entorno

| Variable | Ejemplo | Notas |
| --- | --- | --- |
| `PORT` | `4000` | entero 1–65535 |
| `MONGODB_URI` | `mongodb://localhost:27018/bookvault` | obligatoria |
| `CORS_ORIGIN` | `http://localhost:5173` | origen único permitido |
| `NODE_ENV` | `development` | `development`, `test` o `production` |
| `LOG_LEVEL` | `debug` | nivel de pino |
| `PROVIDER_TIMEOUT_MS` | `3000` | timeout por proveedor, 100–30000 ms |
| `OPEN_LIBRARY_UA` | `BookVault/0.1 (dev)` | User-Agent para Open Library |
| `GOOGLE_BOOKS_API_KEY` | vacío | opcional; solo en el servidor |

## Diagnóstico rápido

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| `docker: command not found` | `PATH` viejo | anteponer la carpeta de Docker |
| `docker-credential-desktop` no encontrado | idem | idem |
| `EADDRINUSE :27018` | otro Mongo | liberar el puerto o cambiarlo en `docker-compose.yml` |
| `permission denied` al matar proceso | proceso elevado | terminal como administrador |
| Tests rojos por import | archivo no creado (TDD) | implementar el módulo |
| `openapi is not a function` | falta extender Zod | `extendZodWithOpenApi(z)` |

## Convenciones

- Archivos y ramas en inglés; textos y comentarios en español.
- Conventional Commits (los escribe el mantenedor).
- Nunca `npm` ni `yarn`; siempre `pnpm`.
