# Plan 001 — Base ejecutable del proyecto

Spec: [spec.md](./spec.md) · Estado: borrador

## Alcance

Cubre RF-1 a RF-6: arranque con configuración validada, comprobación de salud con sus dos
estados, contratos compartidos con tests y orden única de verificación. No incluye UI, modelo de
libro, proveedores ISBN ni despliegue; la app web se crea en la spec 002.

Orden: tooling de raíz → `packages/shared` → config y conexión de la API → salud y app →
OpenAPI → tests → documentación.

## Contratos y datos

- `packages/shared`: `healthStatusSchema` (`ok` | `degraded`), `dbStatusSchema` (`up` | `down`)
  y el tipo `HealthResponse`. Es el único origen del contrato de salud.
- OpenAPI: se registra `GET /health` con `200` y `503`; Swagger y `/openapi.json` solo en
  `development` y `test`.
- MongoDB: ninguna colección todavía. `docker-compose.yml` con `mongo:7` y volumen nombrado
  (`bookvault-mongo-data`); sin migración porque no hay datos.

## Archivos y responsabilidades

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `package.json`, `pnpm-workspace.yaml` | scripts raíz (`dev`, `test`, `check`, `build`) y paquetes | RF-4 |
| `tsconfig.base.json` | opciones estrictas heredadas por todos los paquetes | RF-4, RF-5 |
| `.gitignore`, `.npmrc` | excluir `.env`, `node_modules`, `dist`; lockfile único | RF-3 |
| `docker-compose.yml` | MongoDB local con volumen persistente | RF-6 |
| `packages/shared/src/schemas/health.ts` | esquemas Zod y tipo del contrato | RF-1, RF-5 |
| `packages/shared/src/index.ts` | superficie pública del paquete | RF-5 |
| `apps/api/src/config/env.ts` | validación Zod del entorno al arrancar | RF-3 |
| `apps/api/src/shared/db.ts` | conexión Mongoose y `ping` con timeout | RF-1, RF-2 |
| `apps/api/src/shared/logger.ts` | pino con redacción y sin volcar entorno | RF-3 |
| `apps/api/src/shared/errors.ts` | `AppError` y handler global | RF-2 |
| `apps/api/src/modules/health/health.service.ts` | mapeo puro estado BD → respuesta | RF-1, RF-2 |
| `apps/api/src/modules/health/health.controller.ts` | traduce el resultado a 200/503 | RF-1, RF-2 |
| `apps/api/src/modules/health/health.routes.ts` | ruta `GET /health` | RF-1 |
| `apps/api/src/app.ts` | `createApp({ checkDb })`: app sin `listen` | RF-1, RF-2 |
| `apps/api/src/main.ts` | conecta Mongo, valida entorno y hace `listen` | RF-3, RF-6 |
| `apps/api/src/docs/openapi.ts` | registro OpenAPI desde Zod | RF-1, RF-5 |
| `apps/api/.env.example` | `PORT`, `MONGODB_URI`, `CORS_ORIGIN`, `NODE_ENV`, `LOG_LEVEL` | RF-3 |
| `apps/api/src/modules/health/health.test.ts` | unitarios del mapeo y del controlador | RF-1, RF-2 |
| `apps/api/src/app.test.ts` | Supertest: 200 y 503 con `checkDb` inyectado | RF-1, RF-2 |
| `apps/api/src/config/env.test.ts` | entorno válido, ausente e inválido | RF-3 |

Los tests viven junto al código que prueban; `tests/` de la raíz queda libre para e2e.

## Lógica pura

- `resolveHealth(dbUp: boolean): HealthResponse` → `{ status: 'ok' | 'degraded', db: 'up' | 'down' }`.
  Sin Express, sin Mongoose y sin reloj: mismo resultado para la misma entrada.
- `parseEnv(raw: unknown): Env` → Zod con mensajes en español que nombran la variable, nunca su valor.
- `checkDb(timeoutMs): Promise<boolean>` no es pura: aísla Mongoose del resto y admite un `ping`
  inyectado en tests.

## Algoritmo (pseudocódigo)

```
main:
  env = parseEnv(process.env)        # si falla: log sin valores y exit 1
  conectar Mongo con env.MONGODB_URI # reintento acotado, sin bucle infinito
  app = createApp({ checkDb: () => ping(env, 1000) })
  app.listen(env.PORT)
  en SIGTERM/SIGINT: cerrar servidor y conexión, exit 0

GET /health:
  dbUp = await checkDb()             # 503 si timeout o rechazo
  body = resolveHealth(dbUp)
  status = dbUp ? 200 : 503
  responder(status, body)            # sin versión, rutas ni cadena de conexión
```

## Interfaz

- `GET /health` → `200 {"status":"ok","db":"up"}` o `503 {"status":"degraded","db":"down"}`.
- Sin interfaz de usuario en esta spec.
- Documentación en `/docs` y `/openapi.json` solo fuera de producción.
- Errores del handler: `{ error: { code, message } }`, sin stack traces.

## Decisiones y alternativas descartadas

| Decisión | Por qué | Alternativa descartada |
| --- | --- | --- |
| `checkDb` inyectado en `createApp` | permite probar 200 y 503 sin Mongo real y sin esperas | conectar Mongo en todos los tests (lento y frágil) |
| `ping` con timeout de 1000 ms | respeta el requisito de < 200 ms en local y no cuelga la salud | `readyState` solo (no detecta servidor colgado) |
| Mongo en Docker con volumen | persistencia entre reinicios y cero configuración de cuenta | Atlas local (requiere registro) y Mongo nativo |
| Un único paquete `shared` con Zod | contratos y validación en un solo sitio, como pide la constitución | tipos TS a mano duplicados en API y web |
| OpenAPI registrado a mano desde Zod | no se escribe YAML a mano; el contrato manda | `swagger-jsdoc` con anotaciones (se desincroniza) |
| `.env.example` mínimo (`PORT`, `MONGODB_URI`, `CORS_ORIGIN`, `NODE_ENV`, `LOG_LEVEL`) | las variables de proveedores llegan con su spec | incluir ya claves de Google Books sin uso |
| Sin `apps/web` todavía | la spec excluye UI y evita un paquete vacío | crear Vite ahora y dejarlo en blanco |

## Seguridad (OWASP)

- A02/A09: el error de entorno nombra la variable y el motivo, nunca el valor; pino con `redact`
  para `req.headers.authorization` y sin volcar `process.env`.
- A03: `parseEnv` con Zod en la frontera; cabeceras y query no se usan aún.
- A04: `express.json({ limit: '100kb' })`, timeout de `ping` y cierre ordenado.
- A05: `helmet`, CORS con lista explícita desde `CORS_ORIGIN`, Swagger desactivado con
  `NODE_ENV=production`.
- A07: `express-rate-limit` global con ventana amplia; `/health` incluida.
- A10: no hay URLs externas en esta spec.

## Estrategia de tests

- Vitest unitarios: `resolveHealth` (4 combinaciones), `parseEnv` (válido, ausente, inválido) y
  el controlador con un `checkDb` falso.
- Supertest: `GET /health` con `checkDb` que resuelve `true` → 200 y `false` o timeout → 503,
  comprobando el cuerpo exacto y la ausencia de detalles internos.
- Integración: una prueba con `mongodb-memory-server` que conecta, hace `ping` y cierra.
- Sin Playwright ni Testing Library: no hay UI en esta spec.

## Riesgos y pendientes

- Docker Desktop en Windows puede tardar en arrancar; los tests no dependen de él salvo la
  prueba de integración, que usa memoria.
- `pnpm` 10 exige `packageManager` en el `package.json` raíz; se fija junto con `corepack`.
- Si el volumen de Docker se corrompe, se documenta cómo recrearlo sin tocar datos reales
  (todavía no hay datos).
- OpenAPI y `AGENTS.md` deben mencionar el módulo `health` al implementar.
