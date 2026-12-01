# MEMORY.md — BookVault

Memoria entre sesiones (~50 líneas): estado, decisiones y errores a evitar.

## Estado actual

- v0.15: specs 001–006 implementadas; **571 tests** (128 shared + 193 api + 250 web).
- 006: `GET /api/discovery/search` mezcla Open Library y Google Books, deduplica, marca
  `alreadyInLibrary`, pagina y expone `truncated`/`degraded`; web `/discover` con alta directa.
- 007 (notas y lectura) aprobada el 01/12/2026: spec, plan y tareas escritos, sin código ni tests.
  Implementación manual desde la guía y revert posterior del código.
- Entorno: Mongo 27018, API 4000, web 5173; Google Books usa la clave de `apps/api/.env` y `dev` no
  carga el archivo. Verificación 006 en `bookvault-spec006`; API restaurada sobre `bookvault`.
- Deuda: `pnpm audit` con 9 vulnerabilidades conocidas (2 críticas, 1 alta, 6 moderadas), sin nuevas.
- Windows: si `mongodb-memory-server` falla en paralelo, usar
  `pnpm -r --workspace-concurrency=1 test`.

## Decisiones (y por qué)

- MongoDB + Express + React + TypeScript; sin login ni `ownerId` (una única biblioteca).
- ISBN contra Open Library y Google Books con caché `isbnLookups` 30 días, single-flight y checksum.
- 003: PATCH parcial (`null` vacía), orden por alta descendente, borrado permanente, rate limit
  global 100/min, `isbn13` único parcial y búsqueda por `searchText` escapado.
- 004: comprobación ISBN explícita, `mismatch` por bloques, candidatos solo rellenan vacíos, PATCH
  de solo cambios, sin store global y URL como fuente de verdad del listado.
- 005: `invalid_json` propio, solo por `type: entity.parse.failed` + 400.
- 006: texto consulta ambas fuentes y mezcla; ISBN mantiene OL→GB y caché; sin caché de texto; alta
  directa con `POST /api/books`; `degraded` no se cachea; sin colecciones nuevas.
- 007: `notes` 4.000/20.000 con párrafos, fuera de búsqueda; `isRead` booleano `false`; resumen con
  `isRead` y sin `notes`; botón optimista solo en listado; filtro `read=read|unread`; sin índice ni
  migración. En PATCH, `isRead` sin `default`: ausente = no cambiar.
- ISBN de prueba real: `9788426418197`. SDD con puerta; commits y push del mantenedor.

## Aprendizajes y errores a evitar

- Google Books sin clave da `429`; un `not_found` parcial cacheado dura 30 días.
- Tests de proveedores con ISBN de checksum válido; `mongodb-memory-server` se serializa en Windows.
- `useBlocker` exige router de datos y soltar el bloqueo con un ref durante `navigate`.
- `express.json()` lanza antes de los controladores (`entity.parse.failed`, 400).
- `@bookvault/shared` se publica desde `dist`; el web lo compila antes de dev/test/typecheck/build.
  No existe `pnpm --filter @bookvault/web check`: usar el `check` raíz.
- `model.create()` devuelve documento hidratado: `.toObject()` antes de mapear subdocumentos.
- `isRead` obligatorio en `bookSchema`/`bookSummarySchema` exige actualizar fixtures y normalizar
  documentos antiguos con `?? false`; `default(false)` solo en el alta, nunca en el PATCH.

## Próximos pasos

1. Implementar la 007 desde `specs/007-notes-and-read/`; guía en `docs/aprendizaje/` y revertir.
2. Actualizar `zod`, `zod-to-openapi` y `vitest` para cerrar `pnpm audit`.
3. Despliegue en Hetzner, backups, dominio/HTTPS y e2e con Playwright.
4. `bookvault-spec006` queda como base de prueba con 1 libro; eliminarla solo con permiso.
