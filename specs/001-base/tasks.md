# Tareas 001 — Base ejecutable del proyecto

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Estado: pendiente

Reglas: una tarea cada vez, test primero en rojo, `pnpm test` y `pnpm check` en verde antes de
marcarla, 20–30 min por tarea y ninguna tarea fuera de la spec. Si una tarea se alarga, se
parte en dos antes de seguir.

## Tareas

- [x] **T1. Monorepo raíz.** RF-4, RF-5
  - Hecho cuando: `pnpm install` genera un único `pnpm-lock.yaml`, `pnpm-workspace.yaml` lista
    `apps/*` y `packages/*`, `tsconfig.base.json` aplica los flags estrictos y `pnpm check`
    existe como script y termina en 0 sin paquetes.

- [x] **T2. MongoDB local en Docker.** RF-6
  - Hecho cuando: `docker compose up -d` deja Mongo accesible en `localhost:27018`, y tras
    `docker compose restart` una colección temporal conserva sus documentos (se elimina después).

- [x] **T3. Contratos compartidos.** RF-1, RF-5
  - Hecho cuando: test en rojo primero; `pnpm --filter @bookvault/shared test` y `check` en
    verde, y el paquete exporta `HealthResponse` sin `any`.

- [x] **T4. Configuración de entorno validada.** RF-3
  - Hecho cuando: test en rojo primero; `parseEnv` acepta un entorno válido y rechaza el que
    falta `MONGODB_URI`, el que trae `PORT` no numérico y el que trae `NODE_ENV` desconocido,
    nombrando la variable y nunca su valor.

- [x] **T5. Conexión, logger y errores.** RF-2, RF-3
  - Hecho cuando: `connectDb` reintenta de forma acotada, `pingDb` devuelve `false` al agotar el
    timeout, el logger redacta `req.headers.authorization` y el handler responde
    `{ error: { code, message } }` sin stack trace; tests unitarios en verde.

- [x] **T6. Salud y app inyectable.** RF-1, RF-2
  - Hecho cuando: test en rojo primero; `resolveHealth` cubre las 4 combinaciones y Supertest
    devuelve `200 {"status":"ok","db":"up"}` y `503 {"status":"degraded","db":"down"}` exactos,
    sin versión ni detalles internos.

- [x] **T7. Arranque y cierre ordenado.** RF-3, RF-6
  - Hecho cuando: `pnpm --filter @bookvault/api dev` responde `/health` contra el Mongo de Docker,
    `SIGTERM` cierra servidor y conexión, y la prueba con `mongodb-memory-server` pasa.

- [x] **T8. OpenAPI de `/health`.** RF-1, RF-5
  - Hecho cuando: `/openapi.json` es válido y contiene `GET /health` con `200` y `503`; `/docs`
    responde en `development` y con `NODE_ENV=production` ambas rutas devuelven 404.

- [x] **T9. Cabeceras, CORS y límites.** RF-3
  - Hecho cuando: `helmet` añade cabeceras, CORS solo acepta el origen configurado, el body de
    más de 100 kb devuelve 413 y el rate limit devuelve 429 al superar el cupo; tests en verde.

- [x] **T10. Cierre y verificación.** RF-1 a RF-6
  - Hecho cuando: `pnpm test`, `pnpm check` y `pnpm build` terminan en 0, el README explica el
    arranque desde cero, la spec pasa a `implementada` y `MEMORY.md` queda actualizado.

## Validación

- [x] `pnpm test` y `pnpm check` en verde en los paquetes afectados.
- [x] `pnpm --filter @bookvault/web build` sin errores (si se tocó el frontend; en esta spec no aplica).
- [x] OpenAPI actualizado y `/openapi.json` válido (si cambió el contrato).
- [x] Verificación con Chrome DevTools y MongoDB MCP (si aplica; en esta spec, MongoDB MCP para
      comprobar el volumen y el índice, sin operaciones destructivas).
- [x] Spec y `MEMORY.md` actualizados; cambios sin commitear.
