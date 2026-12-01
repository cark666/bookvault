# Libro del código de BookVault

**Qué es este libro:** una explicación sistemática del código que vive en `apps/api` y `apps/web`.
No es un manual de uso ni una spec: es un recorrido de lectura para entender **qué hace cada archivo,
por qué existe y cómo encajan las piezas**.

**A quién va dirigido:** a una persona con base de programación que quiere entender el stack desde
cero. Cada capítulo introduce los conceptos necesarios antes de usarlos.

**Cómo se generó:** a partir del código real del repositorio el 01/12/2026, con 444 tests en verde
(97 de `packages/shared`, 144 de `apps/api` y 203 de `apps/web`). El código explicado incluye la
spec 005 (JSON mal formado) y la T9 del frontend.

## Mapa de capítulos

| Capítulo | Contenido | Archivos principales |
| --- | --- | --- |
| [01 — Fundamentos y arquitectura](./01-fundamentos-y-arquitectura.md) | HTTP, TypeScript, Zod, React, TanStack Query, Express y Mongoose desde cero; capas y flujo de una petición | `app.ts`, `main.ts`, `packages/shared` |
| [02 — API: arranque, configuración y shared](./02-api-arranque-config-shared.md) | Entorno, Mongo, logger, errores, validación, `/health` y middleware | `config/`, `shared/`, `modules/health/` |
| [03 — API: módulo ISBN](./03-api-isbn.md) | Checksum, normalización, comparación, puntuación, proveedores, caché y validación | `modules/isbn/`, `packages/shared/src/isbn/` |
| [04 — API: libros y OpenAPI](./04-api-libros-openapi.md) | Modelo, índices, repositorio, service, rutas y documentación generada | `modules/books/`, `docs/openapi.ts` |
| [05 — Web: arranque, shell y UI](./05-web-arranque-shell-ui.md) | Vite, router, caché de consultas, `http.ts`, shell, componentes y tokens | `src/main.tsx`, `src/app.tsx`, `components/`, `styles/` |
| [06 — Web: listado y ficha](./06-web-listado-ficha.md) | URL como estado, búsqueda, filtros, paginación, borrado, ficha y validación | `features/books/list/`, `features/books/detail/` |
| [07 — Web: formulario, ISBN y guardia](./07-web-formulario-isbn-guardia.md) | RHF + Zod, autoría, sin ISBN, comprobación, candidatos, PATCH y salida segura | `features/books/form/`, `use-isbn-check.ts` |
| [08 — Pruebas y verificación](./08-pruebas-y-verificacion.md) | Unitarios, integración, componentes, mocks, comandos y verificación manual | `*.test.ts(x)`, `tests/` |

## Cómo leerlo

1. Si vienes de otro lenguaje y no conoces el stack, lee el capítulo 01 completo.
2. Si ya conoces React pero no Express, salta el bloque de React del 01 y lee el de servidor.
3. Si solo te interesa un flujo, usa la tabla anterior: cada capítulo empieza por el problema y
   termina con la verificación.
4. Los capítulos 02–04 son la API; los 05–07, la web; el 08 cierra con la estrategia de pruebas.

## Convenciones del libro

- Las rutas de archivo se escriben desde la raíz del repositorio.
- Los fragmentos de código son reales, completos en lo que explican y con comentarios añadidos para
  señalar el **por qué**.
- «Contrato» significa el esquema Zod de `packages/shared` que comparten API y web.
- «Capa» significa una responsabilidad separada: ruta, controlador, servicio, repositorio o modelo.
- Los términos técnicos se definen la primera vez que aparecen en cada capítulo.

## Inventario del código

### API (`apps/api/src`)

| Archivo | Responsabilidad |
| --- | --- |
| `main.ts` | arranque: entorno, Mongo, índices, servicios, `listen` y cierre ordenado |
| `app.ts` | construye Express sin `listen`: seguridad, parser, rutas, docs y errores |
| `config/env.ts` | validación del entorno con Zod y `EnvError` |
| `shared/db.ts` | conexión Mongoose, ping con timeout y comprobación de salud |
| `shared/logger.ts` | pino con redacción de cabeceras sensibles |
| `shared/errors.ts` | `AppError`, `toErrorResponse`, 413 y `invalid_json` |
| `shared/validate.ts` | middlewares `validateBody`, `validateQuery`, `validateParams` |
| `docs/openapi.ts` | registro OpenAPI 3.1 generado desde Zod |
| `modules/health/health.service.ts` | función pura que decide `ok`/`degraded` |
| `modules/health/health.controller.ts` | traduce la salud a 200/503 |
| `modules/health/health.routes.ts` | monta `GET /health` |
| `modules/isbn/isbn.model.ts` | colección `isbnLookups`, índice único y TTL |
| `modules/isbn/isbn.repository.ts` | lectura/escritura de caché y comprobación de edad |
| `modules/isbn/isbn.service.ts` | caché, proveedores, single-flight, clasificación y respuesta |
| `modules/isbn/isbn.controller.ts` | traduce el resultado ISBN a HTTP |
| `modules/isbn/isbn.routes.ts` | `POST /api/isbn/validate` y rate limit específico |
| `modules/isbn/providers/provider.ts` | interfaz común y `ProviderError` |
| `modules/isbn/providers/http.ts` | `fetch` JSON con timeout, sin redirecciones |
| `modules/isbn/providers/open-library.ts` | proveedor principal y sinopsis best-effort |
| `modules/isbn/providers/google-books.ts` | proveedor de respaldo con varias ediciones |
| `modules/books/books.model.ts` | esquema `books`, subdocumentos e índices |
| `modules/books/books.repository.ts` | CRUD, búsqueda, orden, paginación y duplicados |
| `modules/books/books.service.ts` | reglas de alta, PATCH, validación y borrado |
| `modules/books/books.controller.ts` | HTTP ↔ service |
| `modules/books/books.routes.ts` | cinco rutas de `/api/books` con validación |

### Web (`apps/web/src`)

| Archivo | Responsabilidad |
| --- | --- |
| `main.tsx` | monta React, fuentes y estilos globales |
| `app.tsx` | `QueryClient` y `RouterProvider` |
| `router.tsx` | rutas y layout |
| `pages/not-found-page.tsx` | 404 |
| `lib/http.ts` | única salida de red, timeout y abort |
| `lib/api-error.ts` | `ApiError`, sobre de error y mensajes |
| `lib/format.ts` | fechas, autoría, ISBN, puntuación y contadores |
| `lib/labels.ts` | etiquetas e iconos de estado, motivo y proveedor |
| `lib/query-keys.ts` | claves de caché centralizadas |
| `lib/flash.ts` | aviso breve entre pantallas |
| `lib/book-id.ts` | validación de id antes de pedir |
| `lib/use-document-title.ts` | título del documento |
| `lib/use-unsaved-changes.ts` | `useBlocker` + `beforeunload` |
| `lib/validation-message.ts` | traducción de mensajes de Zod |
| `components/layout/app-shell.tsx` | barra, contenedor, foco de ruta y scroll |
| `components/ui/button.tsx` | botones y clases reutilizables |
| `components/ui/field.tsx` | label, ayuda, error y ARIA |
| `components/ui/input.tsx` | input con tokens |
| `components/ui/textarea.tsx` | textarea con tokens |
| `components/ui/badge.tsx` | badge de estado con icono |
| `components/ui/cover.tsx` | portada y sustituto |
| `components/ui/skeleton.tsx` | carga plana |
| `components/ui/empty-state.tsx` | vacío y sin resultados |
| `components/ui/error-state.tsx` | error con reintento |
| `components/ui/confirm-inline.tsx` | confirmación en línea |
| `features/books/books.api.ts` | seis operaciones tipadas y validación de respuestas |
| `features/books/use-books.ts` | consultas, mutaciones e invalidación |
| `features/books/use-isbn-check.ts` | comprobación explícita y snapshot |
| `features/books/list/list-query.ts` | URL ↔ consulta, página y borrado |
| `features/books/list/list-page.tsx` | estados, cabecera, controles, filas y paginación |
| `features/books/list/book-row.tsx` | fila, portada, datos, badge y acciones |
| `features/books/list/list-controls.tsx` | buscador, filtro y orden |
| `features/books/list/pagination.tsx` | anterior/siguiente y anuncio |
| `features/books/list/delete-book-action.tsx` | borrado con confirmación y foco |
| `features/books/detail/detail-page.tsx` | ficha, estados y borrado |
| `features/books/detail/validation-summary.tsx` | bloque de validación |
| `features/books/detail/differences-list.tsx` | pares etiqueta/valor |
| `features/books/form/form-page.tsx` | alta/edición, carga y navegación final |
| `features/books/form/book-form.tsx` | campos, validación, guardia y acciones |
| `features/books/form/form-values.ts` | modelo, valores iniciales y `hasUnsavedChanges` |
| `features/books/form/authors-field.tsx` | lista de autoría |
| `features/books/form/no-isbn-field.tsx` | interruptor y motivos |
| `features/books/form/isbn-check-panel.tsx` | estados de comprobación y `aria-live` |
| `features/books/form/candidates-list.tsx` | candidatos puntuados |
| `features/books/form/payload.ts` | diff de PATCH |
| `features/books/form/registry-merge.ts` | aplicar registro en `verified`/`mismatch` |
| `features/books/form/candidate-merge.ts` | completar vacíos desde candidato |
| `features/books/form/save-error.ts` | errores de guardado a campos/banner |
| `styles/tokens.css` | colores, tipografía, espacio, radios y movimiento |
| `styles/global.css` | reset, foco, tipografía base y movimiento reducido |

Los `*.module.css` acompañan a cada componente y consumen los tokens; no contienen lógica. Los
`*.test.ts(x)` se explican en el capítulo 08.

## Fuentes y referencias

- Documentación oficial de React 19: <https://react.dev/>
- Documentación oficial de TanStack Query 5: <https://tanstack.com/query/latest>
- Documentación oficial de Express 5: <https://expressjs.com/en/5x/>
- Documentación oficial de Mongoose 8: <https://mongoosejs.com/docs/>
- Documentación oficial de Zod 3: <https://zod.dev/>
- Documentación oficial de React Router 7: <https://reactrouter.com/>
- Documentación oficial de Vitest: <https://vitest.dev/>
- Testing Library: <https://testing-library.com/>
- Código fuente del proyecto: `apps/api/src`, `apps/web/src`, `packages/shared/src`, `specs/`.

## Estado del código que se explica

| Zona | Estado |
| --- | --- |
| Specs 001, 002, 003 y 005 | implementadas |
| Spec 004 (frontend) | T1–T9 hechas; T10 de verificación pendiente |
| API | `/health`, `/api/books` (5 operaciones) y `/api/isbn/validate` |
| Web | listado, ficha, alta, edición, borrado, comprobación de ISBN y guardia de salida |
| Datos | Mongo con `books` e `isbnLookups` |
| Seguridad | helmet, CORS, rate limit, Zod en la frontera, sin secretos en el cliente |
