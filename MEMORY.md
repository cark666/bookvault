# MEMORY.md — BookVault

Memoria entre sesiones (~50 líneas): estado, decisiones y errores a evitar.

## Estado actual

- v0.4: specs 001 (base), 002 (ISBN) y 003 (catálogo) **implementadas**; 238 tests (97 shared +
  141 api). Repo `cark666/bookvault`. Sin frontend todavía.
- API completa del catálogo: alta, listado, ficha, PATCH y borrado en `/api/books`, con OpenAPI.
- Demo real contra Mongo 27018: verified, no_isbn, duplicado 409, checksum 400, búsqueda, filtro,
  PATCH con recálculo, borrado 204/404 y reutilización del ISBN.
- Deuda de seguridad: `pnpm audit` marca 6 avisos (1 alta, 2 críticas, 3 moderadas) en `zod` y
  `vitest`/`@vitest/mocker`; el salto a zod 4 + zod-to-openapi 9 + vitest 5 sigue pendiente.
- Gobernanza: constitución de 6 principios, proceso SDD en `AGENTS.md`, plantillas e índice en
  `specs/README.md`; comando `/feature` en `.opencode/commands/feature.md`.

## Decisiones (y por qué)

- MongoDB + Express + React + TypeScript; sin login ni `ownerId` (una única biblioteca).
- ISBN contra Open Library (principal) y Google Books (respaldo); caché `isbnLookups` 30 días con
  single-flight y checksum local obligatorio.
- Spec 003: solo API; PATCH parcial (`null` vacía); orden por alta descendente; búsqueda por
  título/autoría/ISBN; autoría vacía permitida; borrado permanente; rate limit global 100/min.
- Unicidad de `isbn13` con índice único parcial `$type: 'string'`; al quitar el ISBN se usa
  `$unset` y nunca se guarda `null`.
- Búsqueda: `searchText` normalizado (sin acentos ni puntuación) y `$regex` escapado. Varias
  palabras se exigen con `$and`, en cualquier orden y campo; no se usa `$text`.
- Sinopsis: `registrySynopsis` opcional en el contrato ISBN, tomada de Google Books o de la
  descripción de la edición de Open Library (best-effort) y guardada con el registro.
- Listado con resúmenes (sin sinopsis ni registro) para no inflar la respuesta.
- Recálculo local de `verified`/`mismatch` al cambiar título o autoría sin red; `checkedAt` se
  conserva.
- `req.query` es de solo lectura en Express 5: `validateQuery`/`validateParams` guardan en
  `res.locals`.
- OpenAPI se genera desde `packages/shared`; nunca se escriben esquemas a mano.
- MCPs: Context7 (docs), Chrome DevTools (UI), MongoDB (datos e índices). Supabase descartado.
- Diseño tipo ElevenLabs: monocromo light-only, Geist self-hosted, Lucide y portadas a color.
- SDD con puerta por fase; commits y push del mantenedor; el agente solo lee git.
- Mongo del proyecto en **27018**; Docker Desktop debe estar arrancado.

## Aprendizajes y errores a evitar

- Consultar Context7 antes de estrenar una API: `extendZodWithOpenApi` y `req.query` de Express 5.
- `jscmd=data` de Open Library no trae descripción; hay que pedir la edición para la sinopsis.
- Las entradas de caché anteriores a la 003 no tienen sinopsis: el campo es opcional y no invalida
  la caché; aparecerá al caducar (30 días) o al consultar un ISBN nuevo.
- Un junction colgante en `LocalAppData\Docker` rompe el instalador de Docker Desktop.

## Próximos pasos

1. Spec 004: frontend (tokens, shell, listado, detalle y formulario con buscador por ISBN).
2. Mantenimiento: actualizar `zod`, `zod-to-openapi` y `vitest` para cerrar el audit.
3. Pulido, e2e con Playwright y despliegue en Hetzner (spec propia).
