# Informe — Spec 006: búsqueda externa y alta directa

**Fecha:** 01/12/2026 · **Spec:** 006-discovery-search · **Estado:** implementada

## 1. Qué se ha construido

Una búsqueda de descubrimiento que consulta Open Library y Google Books por título, autoría o ISBN,
mezcla y deduplica los resultados y permite añadirlos a la biblioteca sin pasar por el formulario
manual. El servidor sigue calculando la validación ISBN; el navegador nunca llama a los proveedores.

- `GET /api/discovery/search?q=...&by=title|author|isbn&page=1&limit=10`.
- Mezcla por turnos, deduplicación por ISBN o título+autoría y `alreadyInLibrary` por ISBN.
- Ventana de 40 resultados por fuente, página de 10 y `truncated`/`degraded`.
- Pantalla `/discover` y entrada “Buscar en fuentes” en la cabecera del listado.
- Alta directa con ISBN; sin ISBN exige motivo (`self_published`, `old`, `unknown`).
- OpenAPI 3.1, rate limit de 10/min y tests en shared, API y web.

## 2. Decisiones

| Decisión | Por qué |
| --- | --- |
| Spec nueva 006 | La 004 excluía cambios de contrato/OpenAPI y la importación. |
| Mezclar ambas fuentes en título/autoría | Más cobertura; el usuario ve una sola lista. |
| Modo ISBN con la caché existente | Evita duplicar el registro exacto y respeta la spec 002. |
| Sin caché de texto | Decisión del mantenedor; menos infraestructura. |
| Alta directa con `POST /api/books` | Reutiliza validación, unicidad y errores. |
| Sin ISBN, motivo obligatorio | Coherente con la spec 002 y sin deducir datos. |
| `alreadyInLibrary` solo por ISBN | Evita falsos positivos por título. |
| Sin colecciones nuevas | La spec no necesita persistencia adicional. |

## 3. Problemas encontrados y corregidos

### 3.1. `degraded` no se propagaba en modo ISBN

Al probar el ISBN de Penguin `9788466387743`, Open Library respondía sin registro y Google Books
devolvía `429`; la respuesta salía con `degraded: false`. Se corrigió:

- `IsbnValidationService.lookup` devuelve `degraded`.
- El service de descubrimiento lo propaga al meta en modo ISBN.

### 3.2. Se cacheaban resultados parciales

Cuando Open Library respondía sin registro y Google Books caía, el `not_found` parcial se guardaba
30 días. La spec 002 prohíbe cachear resultados parciales de proveedores caídos. Ahora
`loadRecords` no guarda si `degraded` es true.

Consecuencia: el ISBN `9788466387743` quedó cacheado como `not_found` antes del fix y no se puede
probar con Google Books hasta borrar esa entrada o usar otro ISBN. Se usó `9788426418197` para la
verificación real.

### 3.3. Google Books sin clave

Sin `GOOGLE_BOOKS_API_KEY`, Google Books devuelve `429` desde esta IP. La clave se pegó en
`apps/api/.env`; el script `dev` no carga el archivo, así que la API se arranca cargando ese entorno.
No se ha commiteado ni mostrado la clave.

### 3.4. `pnpm test` en paralelo

La ejecución completa en paralelo falló al arrancar `mongodb-memory-server` por memoria
(`spawn UNKNOWN`, OOM), no por un test. La verificación fiable es
`pnpm -r --workspace-concurrency=1 test` o los paquetes por separado.

## 4. Verificación

| Prueba | Resultado |
| --- | --- |
| Tests en serie | 571 (128 shared + 193 api + 250 web) |
| `pnpm check` | typecheck + lint en verde |
| `pnpm build` | shared, api y web compilan |
| Chrome: entrada | “Buscar en fuentes” navega a `/discover` |
| Chrome: ISBN | `9788426418197` → “El nombre de la rosa”, Google Books, `1–1 de 1` |
| Chrome: autoría | `umberto eco` → 60 resultados mezclados, `truncated`, 10 por página |
| Chrome: alta | “Añadir” → “Añadido y verificado” + “Ver ficha”; ficha y listado correctos |
| Chrome: duplicado | La segunda búsqueda muestra “Ya en tu biblioteca” |
| Consola/red | Sin errores; XHR/fetch solo a `localhost:4000` |
| Responsive | 375 y 1280 sin scroll horizontal |
| MongoDB | `bookvault-spec006` solo con `books` e `isbnLookups`; `isbn13_1` y TTL `fetchedAt_1` |
| Restauración | API devuelta a `bookvault`; biblioteca original con sus 4 libros |

La verificación de alta se hizo sobre la base desechable `bookvault-spec006` para no tocar la
biblioteca del mantenedor. Queda un libro de prueba `verified` en esa base; eliminarla solo con
permiso.

## 5. Cómo probarlo paso a paso

1. `docker compose up -d` y comprueba `bookvault-mongo` en `27018`.
2. Carga `apps/api/.env` y arranca `pnpm --filter @bookvault/api dev`; arranca
   `pnpm --filter @bookvault/web dev`.
3. Abre `http://localhost:5173/` y pulsa “Buscar en fuentes”.
4. Elige ISBN, escribe `9788426418197` y pulsa Buscar.
5. Pulsa “Añadir”; verás el estado calculado por el servidor y “Ver ficha”.
6. Repite la búsqueda: el resultado aparece como “Ya en tu biblioteca”.
7. Prueba autoría (`umberto eco`) para ver la mezcla y el aviso de truncado.
8. Comprueba 375 y 1280 px y que la consola no tiene errores.

## 6. Archivos principales

- `packages/shared/src/schemas/discovery.ts`, `constants/discovery.ts`, `discovery/merge.ts`,
  `discovery/pagination.ts`.
- `apps/api/src/modules/discovery/`, `providers/*-search`, `isbn.service.lookup`,
  `books.repository.findExistingIsbns`, `app.ts`, `main.ts`, `docs/openapi.ts`.
- `apps/web/src/features/discovery/`, `router.tsx`, `list-page.tsx`, `pagination.tsx`,
  `query-keys.ts`.
- Spec, plan, tareas, `AGENTS.md`, `MEMORY.md`, `DESIGN.md`, `HANDOFF.md` y changelog.

## 7. Pendiente

- Mantenimiento de `zod`, `zod-to-openapi` y `vitest` para cerrar `pnpm audit`.
- Despliegue en Hetzner, backups y e2e con Playwright.
- Decidir si se elimina `bookvault-spec006`.
