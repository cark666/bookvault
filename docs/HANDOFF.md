# HANDOFF — relevo de sesión

**Fecha:** 30/11/2026 · **Spec:** `001-base` implementada; `002-isbn` en curso · **T1–T8:** hechas · **Tests:** 134 en verde

## Si abres esto en frío

BookVault es una biblioteca personal de libros (un solo usuario) con validación por ISBN. La
base técnica ya funciona y el módulo ISBN está **en implementación** (T1–T8: núcleo, proveedores,
caché, service y endpoint). Todavía no hay catálogo ni interfaz.

1. Lee `docs/03_PASO_A_PASO.md` (pasos 1–8) y `docs/05_ERRORES_Y_SOLUCIONES.md`.
2. `pnpm install` → `pnpm test` (125 tests) → `pnpm check`.
3. `docker compose up -d` y comprueba `healthy` en el contenedor `bookvault-mongo` (puerto 27018).
4. Sigue `specs/002-isbn/tasks.md`: T1–T8 están hechas y la siguiente es T9.

## Qué funciona hoy

- Monorepo pnpm con TypeScript estricto, ESLint y Prettier.
- `@bookvault/shared`: contrato Zod de salud con 5 tests.
- `@bookvault/api`: entorno validado, conexión con timeout, logger redactado, `AppError`,
  `/health` 200/503, OpenAPI 3.1, Swagger en dev/test, helmet, CORS con callback, rate limit,
  límite de body y cierre ordenado con `SIGTERM`.
- MongoDB 7 en Docker con volumen persistente y healthcheck.
- Spec `002-isbn` y plan **aprobados** con 31 requisitos EARS y 10 tareas.
- **T1 hecha**: `normalizeIsbn`, checksum ISBN-10/13 y conversión a ISBN-13 en
  `packages/shared/src/isbn/`.
- **T2 hecha**: contratos Zod, constantes, similitud de título, autoría, puntuación de candidatos
  y helpers de guardado/edición.
- **T3 hecha**: `PROVIDER_TIMEOUT_MS`, `OPEN_LIBRARY_UA` y `GOOGLE_BOOKS_API_KEY` validados;
  `validateBody` responde 400 sin filtrar valores.
- **T4 hecha**: interfaz de proveedor, `fetchJson` con timeout/`redirect: 'error'` y Open Library
  con fixtures de éxito, vacío, timeout, 5xx, 429 y JSON ilegible.
- **T5 hecha**: Google Books como respaldo, `maxResults` acotado, varias ediciones devueltas sin
  autoselección y portadas `http` descartadas.
- **T6 hecha**: modelo `isbnLookups` con índice único y TTL de 30 días, repository con upsert y
  comprobación de edad.
- **T7 hecha**: service de validación con caché vigente/vencida, Open Library → Google Books,
  `verified`/`mismatch`, `not_found`, `invalid_isbn`, `no_isbn`, `providers_unavailable`,
  máximo de 5 candidatos y single-flight por `isbn13`.
- **T8 hecha**: `POST /api/isbn/validate` con `validateBody`, rate limit propio de 10/min,
  `200`/`400`/`404`/`429`/`503`, inyección del service en `createApp` y construcción de
  proveedores, caché e índices en `main.ts`. 134 tests en total (54 shared + 80 api).

## Verificación ya hecha

| Prueba | Resultado |
| --- | --- |
| `pnpm install` | lockfile al día |
| `pnpm test` | 134 tests en verde (54 shared + 80 api) |
| `pnpm check` | typecheck + lint en verde |
| `pnpm --filter @bookvault/api build` | compila sin errores |
| `docker compose up -d` | `bookvault-mongo` en `healthy` |
| `pnpm build` | shared y api compilan |
| `GET /health` | `{"status":"ok","db":"up"}` |
| Arranque real con Mongo en Docker | `/health` 200 y `POST /api/isbn/validate` con checksum erróneo 400 |
| `GET /openapi.json` y `/docs/` | 200 en desarrollo |

## Siguiente paso

Continuar por **T9**: documentar `POST /api/isbn/validate` en OpenAPI 3.1 con body, cinco estados y
respuestas `200`, `400`, `404`, `429` y `503`, sin datos personales. Después T10 (validación y
cierre).

Recordatorio del plan: `POST /api/isbn/validate`, caché de registros (no de estados), proveedores
secuenciales con timeout de 3 s y `404` para `not_found` / `503` para caída de proveedores.

## Comandos que importan

```bash
pnpm install
pnpm test
pnpm check
pnpm build
docker compose up -d
node --env-file=apps/api/.env apps/api/dist/main.js
```

## Trampas conocidas

- **27017 ocupado**: el servicio de Windows `MongoDB 9.0` arranca solo. Nuestro contenedor usa
  **27018** y `.env` apunta ahí.
- **`PATH` viejo**: si Docker no se reconoce o falla `docker-credential-desktop`, antepón
  `C:\Program Files\Docker\Docker\resources\bin` o abre una terminal nueva.
- **Junction colgante**: se eliminó `LocalAppData\Docker`; si vuelve a pasar tras desinstalar,
  revisa `LinkType`/`Target` antes de reinstalar.
- **Sin git**: no hay repositorio; el estado vive en las specs, `MEMORY.md` y este archivo.
