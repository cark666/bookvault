# HANDOFF — relevo de sesión

**Fecha:** 01/12/2026 · **Specs:** 001–006 implementadas, 007 aprobada · **Tests:** 571 en verde

## Si abres esto en frío

BookVault es una biblioteca personal (un solo usuario) con validación ISBN y descubrimiento externo.
La API, la web y las seis primeras specs están cerradas. La 007 está documentada y pendiente de
implementación; después quedan mantenimiento y despliegue.

1. Lee `docs/03_PASO_A_PASO.md`, `docs/02_ARQUITECTURA.md` y `docs/05_ERRORES_Y_SOLUCIONES.md`.
2. `pnpm install` → `pnpm -r --workspace-concurrency=1 test` → `pnpm check` → `pnpm build`.
3. `docker compose up -d` y comprueba `healthy` en `bookvault-mongo` (puerto 27018).
4. Para la API, exporta o carga `apps/api/.env`; el script `dev` no lo carga solo.

## Qué funciona hoy

- Monorepo pnpm con TypeScript estricto, ESLint, Prettier y Vitest.
- `@bookvault/shared`: contratos de salud, ISBN, libros y descubrimiento; checksum, comparación,
  puntuación, búsqueda, paginación, mezcla/deduplicación y limpieza de texto.
- `@bookvault/api`: entorno validado, Mongo, logger redactado, `AppError`, `/health`, OpenAPI 3.1,
  Swagger en dev/test, helmet, CORS, rate limit global y rate limits específicos.
- `POST /api/isbn/validate` con caché de 30 días, Open Library → Google Books, single-flight,
  `503` para proveedores caídos y `registrySynopsis` best-effort.
- `/api/books` con alta, listado paginado con búsqueda/filtro/orden, ficha, `PATCH` parcial y
  borrado permanente; `isbn13` único con índice parcial.
- `GET /api/discovery/search` por título, autoría o ISBN: Open Library + Google Books, mezcla por
  turnos, deduplicación, `alreadyInLibrary`, `truncated`, `degraded`, página de 10 y rate limit 10/min.
- `@bookvault/web`: shell y rutas; listado con URL como fuente de verdad; ficha; formulario de alta
  y edición con comprobación ISBN y guardia de cambios; `/discover` con búsqueda, alta directa con
  ISBN y alta sin ISBN con motivo; estados de carga, vacío, error, truncado y degradado.
- T9/T10: `useBlocker` + `beforeunload`, foco de ruta, objetivos de 40 px, responsive 375/1280 y
  `prefers-reduced-motion`.

## Verificación ya hecha (spec 006)

| Prueba | Resultado |
| --- | --- |
| `pnpm -r --workspace-concurrency=1 test` | 571 tests (128 shared + 193 api + 250 web) |
| `pnpm check` | typecheck + lint en verde |
| `pnpm build` | shared, api y web compilan |
| Chrome DevTools | enlace desde el listado, `/discover`, búsqueda ISBN y autoría, mezcla OL+GB, truncado, alta `verified`, ficha, listado y duplicado |
| Red | XHR/fetch solo a `localhost:4000`; portadas por CDN `https` |
| Responsive | 375 y 1280 sin scroll horizontal |
| MongoDB | `bookvault-spec006` solo con `books` e `isbnLookups`; índice `isbn13_1` y TTL `fetchedAt_1` |
| Restauración | API devuelta a `bookvault`; biblioteca original intacta |

## Spec 007 — documentada, pendiente de implementar

- Contrato aprobado: `notes` (texto plano, 4.000 guardadas / 20.000 de entrada, conserva párrafos)
  e `isRead` (booleano, `false` por defecto). Sin colecciones, índices ni migración.
- `isRead` va en el resumen del listado; `notes` solo en la ficha. No se buscan notas.
- Interfaz: notas y switch en alta/edición, botón rápido “Leído/Pendiente” en el listado (PATCH
  parcial optimista) y filtro `read=read|unread`. La ficha solo muestra el estado.
- Archivos: `specs/007-notes-and-read/spec.md`, `plan.md` y `tasks.md`; las tareas están sin marcar.
- La implementación se hará desde una guía de aprendizaje en `docs/aprendizaje/007-notas-y-leido.md`,
  que se escribirá con el código real y después se revertirá el código.

## Siguiente paso

1. **Implementar la 007** siguiendo `specs/007-notes-and-read/plan.md` y `tasks.md`, con test primero
   y verificación completa; después escribir la guía y revertir el código.
2. **Mantenimiento del audit**: subir `zod`, `zod-to-openapi` y `vitest` a versiones parcheadas y
   repetir test/check/build.
3. **Despliegue** en Hetzner, backups, dominio y HTTPS (spec propia).
4. **e2e con Playwright** del flujo completo (spec propia).
5. `bookvault-spec006` queda como base de prueba local con 1 libro; eliminarla solo con permiso.

## Comandos que importan

```bash
pnpm install
pnpm -r --workspace-concurrency=1 test
pnpm check
pnpm build
docker compose up -d
pnpm --filter @bookvault/api dev
pnpm --filter @bookvault/web dev
```

Al arrancar la API, carga `apps/api/.env` (Mongo, CORS, timeouts y `GOOGLE_BOOKS_API_KEY`).

## Trampas conocidas

- **27017 ocupado**: el servicio Windows `MongoDB 9.0` arranca solo. El contenedor usa **27018**.
- **Variables de entorno**: `pnpm --filter @bookvault/api dev` no carga `.env`; cárgalo o expórtalo.
- **Google Books**: sin clave devuelve `429`; con clave, la búsqueda mezcla ambas fuentes.
- **Caché parcial antigua**: un `not_found` cacheado antes del fix de `degraded` dura 30 días.
- **Tests en paralelo**: `pnpm test` puede fallar por memoria de `mongodb-memory-server` en Windows;
  usa `--workspace-concurrency=1`.
- **Watchers huérfanos**: varios `tsx watch` comparten el 4000; mata el árbol y deja uno.
- **`useBlocker`**: solo con router de datos; tras guardar, suelta el bloqueo con un ref síncrono.
- **Movimiento reducido**: baja los tokens de duración; no pelees con la especificidad CSS.
- **Git activo**: commits y push los hace el mantenedor; el agente solo usa comandos de lectura.
