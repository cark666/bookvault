# HANDOFF — relevo de sesión

**Fecha:** 30/11/2026 · **Specs:** 001, 002 y 003 implementadas; 004 aprobada · **Tests:** 238 en verde

## Si abres esto en frío

BookVault es una biblioteca personal de libros (un solo usuario) con validación por ISBN. La base,
el módulo ISBN y el **catálogo CRUD** están implementados. Falta la interfaz (spec 004).

1. Lee `docs/03_PASO_A_PASO.md` (pasos 1–8), `docs/02_ARQUITECTURA.md` y
   `docs/05_ERRORES_Y_SOLUCIONES.md`.
2. `pnpm install` → `pnpm test` (238 tests) → `pnpm check` → `pnpm build`.
3. `docker compose up -d` y comprueba `healthy` en `bookvault-mongo` (puerto 27018).
4. La **spec 004** (frontend) está aprobada y su plan/tareas aprobados; T1 (scaffold, tooling,
   tokens y estilos globales) está hecha. Continuar por T2.

## Qué funciona hoy

- Monorepo pnpm con TypeScript estricto, ESLint y Prettier.
- `@bookvault/web` (T1): Vite 7, React 19, Vitest, tokens de `DESIGN.md`, estilos globales, Geist
  self-hosted y un test de humo. Shell y pantallas pendientes (T2–T10).
- `@bookvault/shared`: contratos de salud, ISBN y libros; checksum, comparación, puntuación,
  búsqueda normalizada, paginación, limpieza de texto y recálculo de validación.
- `@bookvault/api`: entorno validado, Mongo con timeout, logger redactado, `AppError`, `/health`,
  OpenAPI 3.1, Swagger en dev/test, helmet, CORS con callback, rate limit global y cierre ordenado.
- **Spec 002**: `POST /api/isbn/validate` con caché de 30 días, Open Library → Google Books,
  single-flight, `503` para proveedores caídos y `registrySynopsis` best-effort.
- **Spec 003**: `/api/books` con las cinco operaciones:
  - alta con ISBN (validación en servidor, 409 duplicado, 503 proveedores) o sin ISBN (`no_isbn`);
  - listado paginado con búsqueda multi-palabra sin acentos, filtro por estado y orden;
  - ficha completa;
  - `PATCH` parcial con `null` para vaciar, revalidación al cambiar ISBN y recálculo local al
    cambiar título o autoría;
  - borrado permanente que libera el ISBN.
- Colección `books` con índice único parcial de `isbn13`, índice de orden y de filtro por estado.
- OpenAPI documenta las cinco rutas, query, params, sobres y errores `400/404/409/429/503`.

## Verificación ya hecha

| Prueba | Resultado |
| --- | --- |
| `pnpm install` | lockfile al día |
| `pnpm test` | 239 tests en verde (97 shared + 1 web + 141 api) |
| `pnpm check` | typecheck + lint en verde |
| `pnpm build` | shared, api y web compilan |
| `docker compose up -d` | `bookvault-mongo` en `healthy` (27018) |
| Demo `POST /api/books` | verified 201, no_isbn 201, duplicado 409, checksum 400 |
| Demo listado | paginación, búsqueda multi-palabra, filtro `no_isbn`, id inválido 400 |
| Demo PATCH | título → `mismatch` con `checkedAt` intacto; quitar ISBN → `no_isbn` |
| Demo DELETE | 204, segundo borrado 404 y ISBN reutilizable después |
| MongoDB MCP | 2 libros, 4 entradas de caché y cero `rawPayload` en `books` |
| Índices `books` | único parcial `isbn13`, `createdAt`, `validation.status` |
| `pnpm audit` | ⚠️ 9 vulnerabilidades por rutas (2 críticas, 1 alta, 6 moderadas) de `zod`, `tinypool` y `vitest`/`@vitest/mocker` |
| Chrome DevTools (T1) | consola limpia, Geist cargada, 375/1280 sin scroll horizontal |

## Siguiente paso

Continuar la **spec 004** por **T2**: cliente HTTP, errores, formato, shell y rutas. Después,
listado, ficha y formulario con comprobación de ISBN. Consumirá `/api/books` y
`/api/isbn/validate`; ninguna llamada a proveedores desde el navegador. Antes de desplegar,
resolver la deuda de `pnpm audit` en una spec de mantenimiento.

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

- **27017 ocupado**: el servicio Windows `MongoDB 9.0` arranca solo. El contenedor usa **27018**.
- **Docker apagado**: `docker compose` falla con `npipe`; abre Docker Desktop y espera a `healthy`.
- **`PATH` viejo**: si `docker-credential-desktop` falla, antepón
  `C:\Program Files\Docker\Docker\resources\bin` o abre una terminal nueva.
- **Express 5**: `req.query` es un getter; la query validada vive en `res.locals`.
- **Open Library `jscmd=data` no trae descripción**: la sinopsis se pide a `/isbn/{isbn}.json`.
- **Caché previa sin sinopsis**: las entradas antiguas de `isbnLookups` no tienen el campo; es
  opcional y no fuerza invalidación.
- **Git activo**: repo `cark666/bookvault`; commits y push los hace el mantenedor y el agente solo
  usa comandos de lectura.
