# 09 — Changelog

Lo más reciente arriba.

## 2026-12-01 — spec 006: búsqueda externa y alta directa

### Añadido
- `GET /api/discovery/search` por título, autoría o ISBN, con mezcla de Open Library y Google Books,
  deduplicación, `alreadyInLibrary`, `truncated` y `degraded`.
- Búsqueda en los dos proveedores, lógica pura de mezcla/paginación en `@bookvault/shared` y consulta
  `findExistingIsbns` en el repositorio de libros.
- Pantalla `/discover`, entrada "Buscar en fuentes" en la cabecera del listado, filas con fuentes y
  duplicado, alta directa con ISBN y alta sin ISBN con motivo.
- OpenAPI, rate limit de 10/min, tests de shared/api/web e informe
  `docs/informes/2026-12-01-spec-006-discovery.md`.

### Corregido
- `lookup` de ISBN devuelve `degraded` y el modo ISBN lo propaga.
- Un resultado con una fuente caída ya no se cachea; antes podía fijar un `not_found` parcial 30 días.

### Verificado
- `pnpm -r --workspace-concurrency=1 test`: 571 tests (128 shared + 193 api + 250 web).
- `pnpm check` y `pnpm build`: en verde.
- Chrome sobre `bookvault-spec006`: búsqueda ISBN/autoría, mezcla, truncado, alta `verified`, ficha,
  listado y duplicado; consola limpia y XHR solo a `localhost:4000`; 375/1280 sin scroll.
- MongoDB: solo `books` e `isbnLookups`, índice `isbn13_1` y TTL `fetchedAt_1`. API restaurada a
  `bookvault`; biblioteca original intacta.

### Pendiente
- Deuda de `pnpm audit` (9 vulnerabilidades del tooling) y spec de despliegue.
- `bookvault-spec006` queda como base de prueba con 1 libro; eliminar solo con permiso.

## 2026-12-01 — T10: verificación y cierre de la spec 004

### Añadido
- `HttpRequestOptions.acceptStatuses`: estados no 2xx que traen un cuerpo válido del contrato.
- Tests de regresión: diferencias planas al crear un libro `mismatch` y `404` de `not_found` aceptado
  por `validateIsbn`.
- Informe `docs/informes/2026-12-01-t10-verificacion.md`.

### Corregido
- El alta devolvía los subdocumentos de Mongoose (`$__`, `__parentArray`, `$__parent`) dentro de
  `validation.differences`; ahora `repository.create()` usa `toObject()`.
- El `404` de `not_found` se trataba como error genérico en el cliente; `validateIsbn` lo acepta y lo
  valida con el esquema compartido.

### Verificado
- `pnpm test`: 447 tests (97 shared + 145 api + 205 web).
- `pnpm check` y `pnpm build`: en verde.
- Chrome DevTools sobre `bookvault-spec004`: vacío, `verified`, `mismatch`, `not_found`, sin ISBN,
  búsqueda, filtro, orden, paginación con retroceso de página, ficha, edición con cambio de ISBN,
  quitar ISBN, borrado, `409`, `429` y `503`; consola limpia y solo red a `localhost:4000`.
- Responsive 375 y 1280 sin scroll horizontal.
- MongoDB MCP: `validation.status` guardado, índice único parcial `isbn13_1` y TTL `fetchedAt_1`
  (`2592000` s).

### Cerrado
- Spec `004-frontend` pasa a `implementada`; las 10 tareas y la validación están marcadas.

### Pendiente
- Deuda de `pnpm audit` (9 vulnerabilidades del tooling) y spec de despliegue.

## 2026-12-01 — spec 005: JSON mal formado devuelve 400

### Añadido
- `toErrorResponse` reconoce el error `entity.parse.failed` de `body-parser` y devuelve
  `400 { error: { code: 'invalid_json', message } }`.
- Test unitario del mapeo y test HTTP con `POST /api/books` y cuerpo roto.
- OpenAPI: ejemplo `invalidJson` en los `400` de `POST /api/books`, `PATCH /api/books/{id}` y
  `POST /api/isbn/validate`.

### Decidido
- `invalid_json` es un código propio, no `validation_error`, para distinguir sintaxis de contrato.
- Solo se reconoce por `type: 'entity.parse.failed'` y estado 400; un 400 ajeno sigue siendo 500.
- El mensaje visible es genérico y no incluye la posición ni el mensaje del parser.

### Verificado
- `pnpm --filter @bookvault/api test`: 144 tests en verde.
- `pnpm check` y `pnpm build`: en verde.
- `curl` contra la API local: `400 {"code":"invalid_json"}`; `/openapi.json` incluye los ejemplos.
- Spec 005 marcada como **implementada**.

### Pendiente
- T10 de la spec 004 y deuda de `pnpm audit`.

## 2026-12-01 — T9: cambios sin guardar, foco, 40 px y responsive

### Añadido
- `apps/web/src/lib/use-unsaved-changes.ts`: `useBlocker` para navegación interna y `beforeunload`
  para recarga o cierre.
- `hasUnsavedChanges(isDirty, noIsbn, initialNoIsbn)`: incluye el interruptor que vive fuera de RHF.
- Confirmación en línea «Tienes cambios sin guardar · Salir sin guardar · Seguir editando», con foco
  en la opción segura y Escape para quedarse.
- Foco de ruta con `MutationObserver`: la ficha y la edición enfocan su título cuando termina la
  carga; la edición prefiere el campo de título (`data-route-focus`).
- Retorno de foco al botón «Eliminar» tras cancelar en ficha y listado; foco en el título del
  listado tras confirmar un borrado.
- Tests nuevos: guardia, `beforeunload`, foco de borrados, foco de ficha/edición y cambios sin
  guardar (203 tests web).

### Cambiado
- `--ghost-height` pasa de 32 a 40 px y `DESIGN.md` se alinea con el objetivo táctil de 40 × 40.
- Las filas del listado se apilan en móvil (texto, badge y acciones) sin scroll horizontal.
- `BookForm` devuelve el libro guardado y `FormPage` navega después de `reset()`, con un ref que
  permite la salida.
- `prefers-reduced-motion` baja los tokens `--duration-*` a 0.01 ms.

### Corregido
- El anillo de foco del `h1` ya no aparece al cargar; los controles conservan su anillo.
- El foco ya no se pierde al entrar en la ficha ni al cancelar un borrado.
- Las transiciones sí se desactivan con movimiento reducido (antes perdían por especificidad).

### Verificado
- `pnpm test`: 441 tests en verde (97 shared + 141 api + 203 web).
- `pnpm check` y `pnpm --filter @bookvault/web build`: en verde.
- Chrome DevTools: consola limpia; red solo a `localhost:4000`; sin Open Library ni Google Books;
  375/768/1280 sin scroll horizontal; `outline: none` en el `h1`; foco en la ficha; guardia real con
  «Seguir editando» y «Salir sin guardar»; `transition-duration: 1e-05s` con movimiento reducido.
- Informe `docs/informes/2026-12-01-t9-cambios-sin-guardar.md`.

### Pendiente
- T10: recorrido completo con Chrome DevTools y MongoDB MCP, cierre de la spec 004.
- Deuda de `pnpm audit` y JSON malformado que devuelve 500 en la API.

## 2026-11-30 — spec 003 implementada: catálogo CRUD

### Añadido
- `packages/shared`: constantes de libros, esquemas Zod (libro, resumen, alta, `PATCH`, listado,
  id), `normalizeSearchText`, `buildBookSearchText`, `escapeRegex`, `buildPaginationMeta`,
  `sanitizePlainText`, `truncateText`, `normalizeSynopsisText` y `recalculateValidation`.
- Sinopsis en el módulo ISBN: `ProviderRecord.synopsis`, `registrySynopsis` opcional en
  `verified`/`mismatch`, `description` de Google Books, descripción best-effort de la edición de
  Open Library y persistencia en `isbnLookups`.
- `apps/api/src/modules/books/`: modelo Mongoose, repositorio, service, controladores y rutas con
  las cinco operaciones de `/api/books`.
- `apps/api/src/shared/validate.ts`: `validateQuery` y `validateParams` sobre `res.locals`, y
  helpers tipados para leerlos (Express 5 no permite reasignar `req.query`).
- Índices de `books`: único parcial de `isbn13` (`$type: 'string'`), orden por `createdAt` y
  filtro por `validation.status`; `ensureBookIndexes()` al arrancar.
- OpenAPI de las cinco rutas con query, params, sobres y respuestas `200/201/204/400/404/409/429/503`.
- Informe `docs/informes/2026-11-30-spec-003-implementacion.md`.

### Decidido
- La búsqueda exige todas las palabras con `$and`, en cualquier orden y campo, sobre `searchText`
  normalizado y con `$regex` escapado.
- El listado devuelve resúmenes sin sinopsis ni registro; la ficha devuelve el libro completo.
- `PATCH` usa `null` para vaciar; `undefined` conserva. Quitar el ISBN exige motivo y conserva la
  sinopsis del libro.
- Cambiar el ISBN descarta el registro anterior y la sinopsis previa; sin sinopsis nueva en la
  edición, se usa la del registro o se queda sin ella.
- Cambiar solo título o autoría recalcula el estado sin red y conserva `checkedAt`.
- Las entradas de caché anteriores a esta spec no tienen sinopsis: el campo es opcional y no
  invalida la caché.

### Verificado
- `pnpm test`: 238 tests en verde (97 shared + 141 api).
- `pnpm check` y `pnpm build`: en verde.
- Demo contra Mongo 27018: verified 201, no_isbn 201, duplicado 409, checksum 400, listado con
  metadatos, búsqueda multi-palabra, filtro, 400/404 de id, PATCH `mismatch` con `checkedAt`
  intacto, borrado 204/404 y ISBN reutilizado.
- MongoDB MCP: colecciones `books` e `isbnLookups`; 2 libros, 4 entradas de caché y ningún
  `rawPayload` en libros; índices únicos y de consulta creados.
- `pnpm audit`: 6 avisos (1 alta, 2 críticas, 3 moderadas) de `zod` y `vitest`.

### Cerrado
- Spec `003-books` y T1–T10 quedan **implementadas**; `specs/README.md`, `ROADMAP.md`, `SPEC.md`,
  `MEMORY.md`, `HANDOFF.md` y `docs/README.md` actualizados.

### Pendiente
- Spec 004: frontend (tokens, shell, listado, detalle y formulario).
- Mantenimiento: zod 4, zod-to-openapi 9 y vitest 5 para cerrar el audit.

## 2026-11-30 — spec 003 aprobada, plan y tareas del catálogo

### Decidido
- Clarificación con el mantenedor: la 003 es **solo API** (la UI es la 004), PATCH parcial con
  `null` para vaciar opcionales, orden por fecha de alta descendente, búsqueda por título, autoría
  e ISBN, autoría vacía permitida, borrado permanente, rate limit global de 100/min y candidatos
  de `not_found` fuera de la ficha.
- Se añade `synopsis` opcional al libro: se toma del registro cuando exista y es editable; no
  interviene en la validación ni en la búsqueda. Al cambiar el ISBN se descarta.
- `packages/shared` gana constantes, esquemas y helpers de catálogo; la spec 002 añade
  `registrySynopsis` opcional a `verified`/`mismatch`.

### Añadido
- `specs/003-books/spec.md` actualizada a **aprobada** con 41 requisitos EARS, sinopsis, PATCH y
  tabla de decisiones de clarificación; sin dudas abiertas.
- `specs/003-books/plan.md`: contratos, colección `books`, índices (único parcial de `isbn13`),
  búsqueda con `searchText`, algoritmo de alta/edición/listado/borrado, seguridad y tests.
- `specs/003-books/tasks.md`: 10 tareas con "hecho cuando".
- Revisión de `specs/002-isbn/spec.md` (RF-22 y RF-32) para la sinopsis del registro.
- Informe `docs/informes/2026-11-30-spec-003-plan.md`.

### Actualizado
- `specs/README.md`, `MEMORY.md`, `HANDOFF.md`, `ROADMAP.md` y `docs/SPEC.md` con la 003 aprobada.

### Pendiente
- Aprobar el plan y las tareas; después, implementar T1–T10. Sin código todavía.

## 2026-11-30 — T10: validación manual y cierre de la spec 002

### Añadido
- Validación manual contra proveedores reales con `POST /api/isbn/validate`:
  - `verified` 200 con `9780141439518` (*Pride and Prejudice*, Jane Austen).
  - `mismatch` 200 reutilizando la caché y cambiando título, autoría, año y editorial.
  - `not_found` 404 con `9784242424244`.
  - `invalid_isbn` 400 con checksum alterado.
  - `no_isbn` 200 con `noIsbnReason: "old"`.
- Caída simulada de ambos proveedores con `--use-env-proxy` y un proxy inválido: 503
  `providers_unavailable`, sin confundirse con `not_found`.
- MongoDB MCP contra `mongodb://localhost:27018/bookvault`:
  - 4 documentos en `isbnLookups` con `isbn13`, `source`, `records`, `rawPayload` y `fetchedAt`.
  - Índice único `isbn13_1` y TTL `fetchedAt_1` con `expireAfterSeconds: 2592000`.
  - El `503` no generó entrada de caché.
- Informe `docs/informes/2026-11-30-t10-validacion-cierre.md`.

### Cerrado
- `specs/002-isbn/spec.md` pasa a **implementada**; T10 y la validación de `tasks.md` quedan
  marcadas.
- `specs/README.md`, `docs/ROADMAP.md`, `docs/SPEC.md`, `docs/README.md`, `MEMORY.md` y
  `HANDOFF.md` actualizados.

### Verificado
- `pnpm test`: 135 tests en verde (54 shared + 81 api).
- `pnpm check` y `pnpm build`: en verde.
- `/openapi.json` y `/docs/`: 200 con la ruta ISBN documentada.

### Pendiente
- **Deuda de seguridad**: `pnpm audit` marca `zod` (alta) y `vitest`/`tinypool` (críticas de
  desarrollo). El salto a `zod` 4 + `zod-to-openapi` 9 + `vitest` 5 se hará en una spec de
  mantenimiento antes del despliegue.
- Siguiente funcionalidad: spec 003, CRUD de libros con validación y OpenAPI.

## 2026-11-30 — T9: OpenAPI del endpoint ISBN

### Añadido
- `apps/api/src/docs/openapi.ts`: registra `POST /api/isbn/validate` con body obligatorio,
  `IsbnValidateRequest`, `IsbnValidateSuccessResponse` (`verified`, `mismatch`, `no_isbn`),
  `IsbnNotFoundResponse` y `IsbnErrorResponse`.
- Documentadas las respuestas `200`, `400`, `404`, `429` y `503`, la diferencia entre
  `not_found` y proveedor caído, los cinco estados y el límite de 10 validaciones por minuto.
- Ejemplos públicos para request, `verified`, `mismatch`, `no_isbn`, `invalid_isbn`,
  `validation_error`, `not_found`, `too_many_requests` y `providers_unavailable`.
- Test de OpenAPI que comprueba la ruta, el body, los cinco estados, las cinco respuestas y los
  ejemplos sin datos personales.
- Informe `docs/informes/2026-11-30-t9-openapi.md`.

### Decidido
- El esquema de respuesta 200 reutiliza los esquemas compartidos y muestra los tres estados
  guardables; el 404 usa el esquema específico de `not_found` para no mezclarlo con errores.
- No se duplican esquemas a mano: todo se genera desde `packages/shared`.

### Verificado
- `pnpm --filter @bookvault/api test`: 81 tests en verde.
- `pnpm test`: 135 tests en verde (54 shared + 81 api).
- `pnpm check` y `pnpm --filter @bookvault/api build` en verde.
- `/openapi.json` generado con la ruta, el body y las cinco respuestas.

### Pendiente
- T10: validación manual con proveedores reales, MongoDB MCP, índices y cierre de la spec.

## 2026-11-30 — T8: endpoint y cableado

### Añadido
- `apps/api/src/modules/isbn/isbn.controller.ts`: traduce el resultado del service a `200`
  (`verified`, `mismatch`, `no_isbn`), `404` (`not_found` con candidatos), `400`
  (`invalid_isbn`) y `503` (`providers_unavailable`). El resto de fallos pasa por `AppError`.
- `apps/api/src/modules/isbn/isbn.routes.ts`: `POST /api/isbn/validate` con `validateBody`, rate
  limit propio de 10 peticiones por minuto y respuesta `429` con el sobre `{ error }`.
- `apps/api/src/app.ts`: `createApp` recibe `isbnService` e `isbnRateLimitMax`; monta
  `/api/isbn` solo si el service está inyectado.
- `apps/api/src/main.ts`: crea proveedores, repository de caché y service desde el entorno, y
  asegura los índices de `isbnLookups` al arrancar.
- 9 tests de Supertest: `200` (`verified`, `mismatch`, `no_isbn`), `404`, `400` de checksum,
  `400` de contrato sin llamar al service, `503`, rate limit propio y `/health` intacto.
- Informe `docs/informes/2026-11-30-t8-endpoint.md`.

### Decidido
- `not_found` responde `404` con el cuerpo del estado (`status`, `isbn13`, `candidates`,
  `checkedAt`) para no perder los candidatos; los demás errores usan `{ error: { code, message } }`.
- El rate limit del endpoint es 10/min, más estricto que el global de 100/min.

### Verificado
- `pnpm --filter @bookvault/api test`: 80 tests en verde.
- `pnpm test`: 134 tests en verde (54 shared + 80 api).
- `pnpm check` y `pnpm --filter @bookvault/api build` en verde.
- Arranque real con `bookvault-mongo` en Docker: `/health` 200 y checksum erróneo 400.

### Pendiente
- T9: documentar la ruta, el body y las cinco respuestas en OpenAPI 3.1.

## 2026-11-30 — T7: service de validación ISBN

### Añadido
- `apps/api/src/modules/isbn/isbn.service.ts`: orquestación de caché `isbnLookups`, Open Library
  como fuente principal y Google Books como respaldo; clasificación `verified`/`mismatch`,
  `not_found`, `invalid_isbn`, `no_isbn` y `providers_unavailable` (503), máximo de 5 candidatos y
  single-flight por `isbn13`.
- Relectura de caché dentro del vuelo compartido: dos peticiones simultáneas no duplican la
  consulta ni la escritura, y una que llega tarde reutiliza la entrada recién guardada.
- Los candidatos excluyen el registro exacto ya devuelto como `registryTitle`; se guardan todos
  los registros del proveedor y su JSON crudo serializado en la caché.
- 13 tests unitarios con proveedores y caché falsos: caché vigente/vencida, fallbacks, resultado
  mixto, ambos caídos, comparación, límite de 5, `no_isbn`, `invalid_isbn` y single-flight. Ningún
  test hace red real.
- Informe `docs/informes/2026-11-30-t7-service-validacion.md`.

### Verificado
- `pnpm --filter @bookvault/api test`: 71 tests en verde.
- `pnpm test`: 125 tests en verde (54 shared + 71 api).
- `pnpm check` y `pnpm --filter @bookvault/api build` en verde.

### Pendiente
- T8: endpoint `POST /api/isbn/validate`, rate limit específico y cableado en `createApp`/`main`.

## 2026-11-30 — T6: caché `isbnLookups`

### Añadido
- `apps/api/src/modules/isbn/isbn.model.ts`: colección `isbnLookups` con `isbn13`, `source`,
  `records`, `rawPayload` y `fetchedAt`; índice único en `isbn13` e índice TTL de 30 días.
- `apps/api/src/modules/isbn/isbn.repository.ts`: `findFresh`, `save` con upsert y comprobación
  de edad en la aplicación.
- `ensureIsbnLookupIndexes` para crear los índices de forma idempotente.
- 5 tests de integración con `mongodb-memory-server`: alta/lectura, expiración, ISBN distinto,
  upsert y ambos índices.
- Informe `informes/2026-11-30-t6-cache-isbn.md`.

### Verificado
- `pnpm --filter @bookvault/api test`: 58 tests en verde.
- `pnpm test`: 112 tests en verde (54 shared + 58 api).
- `pnpm check` y `pnpm --filter @bookvault/api build` en verde.

### Pendiente
- T7: service de validación con fallback, comparación, candidatos y single-flight.

## 2026-11-30 — T5: proveedor Google Books

### Añadido
- `apps/api/src/modules/isbn/providers/google-books.ts`: URL fija, `maxResults` acotado a 10,
  clave de API opcional, varias ediciones como registros y portadas `https`.
- 8 tests nuevos: URL con y sin clave, varias ediciones sin autoselección, candidatos puntuados
  con `rankCandidates`, respuesta vacía, items sin título, timeout, 5xx, 429, JSON ilegible y
  forma inesperada.
- La puntuación y el recorte a cinco candidatos se aplican en el service (T7) con
  `rankCandidates` de `@bookvault/shared`.
- Informe `informes/2026-11-30-t5-google-books.md`.

### Verificado
- `pnpm --filter @bookvault/api test`: 53 tests en verde.
- `pnpm test`: 107 tests en verde (54 shared + 53 api).
- `pnpm check` y `pnpm --filter @bookvault/api build` en verde.

### Pendiente
- T6: modelo y repository de `isbnLookups` con índice único y TTL.

## 2026-11-30 — T4: proveedor Open Library

### Añadido
- `apps/api/src/modules/isbn/providers/provider.ts`: interfaz común, `ProviderRecord`,
  `ProviderResult` y `ProviderError` sin URL ni cuerpo.
- `apps/api/src/modules/isbn/providers/http.ts`: `fetchJson` con `AbortSignal.timeout` y
  `redirect: 'error'`.
- `apps/api/src/modules/isbn/providers/open-library.ts`: URL fija, `OPEN_LIBRARY_UA`, mapeo de
  título, autoría, año, editorial y portada `https`.
- 13 tests nuevos: timeout, red, 5xx, 429, JSON ilegible, portada `http` descartada y URL no
  filtrada.
- Informe `informes/2026-11-30-t4-open-library.md`.

### Verificado
- `pnpm --filter @bookvault/api test`: 45 tests en verde.
- `pnpm test`: 99 tests en verde (54 shared + 45 api).
- `pnpm check` y `pnpm --filter @bookvault/api build` en verde.

### Pendiente
- T5: proveedor de Google Books y candidatos puntuados.

## 2026-11-30 — T3: entorno y middleware de validación

### Añadido
- `apps/api/src/config/env.ts`: `PROVIDER_TIMEOUT_MS` (100–30000, 3000 por defecto),
  `OPEN_LIBRARY_UA` y `GOOGLE_BOOKS_API_KEY` opcional; los errores no muestran valores.
- `apps/api/src/shared/validate.ts`: `validateBody` con Zod, `400 validation_error` y detalles
  limitados a ruta y mensaje.
- Tests de las tres variables nuevas y del middleware, incluido un cuerpo con un valor secreto
  que no debe aparecer en la respuesta.
- Variables nuevas en `.env.example`, `docs/01_SETUP.md` y `docs/07_COMANDOS_Y_MANUAL.md`.
- Informe `informes/2026-11-30-t3-entorno-middleware.md`.

### Verificado
- `pnpm --filter @bookvault/api test`: 32 tests en verde.
- `pnpm test`: 86 tests en verde (54 shared + 32 api).
- `pnpm check` y `pnpm --filter @bookvault/api build` en verde.

### Pendiente
- T4: interfaz de proveedor, `fetch` con timeout y Open Library.

## 2026-11-30 — T2: contratos, comparación y puntuación

### Añadido
- `packages/shared/src/constants/isbn.ts`: estados, motivos, umbral 0,9, máximo de candidatos,
  TTL, timeouts, límites y pesos de puntuación.
- `packages/shared/src/schemas/isbn.ts`: request, response, candidato, diferencias y estados con
  Zod; puerto `https` obligatorio en portadas.
- `packages/shared/src/isbn/compare.ts`: normalización de texto, Levenshtein, autores y
  clasificación `verified`/`mismatch`.
- `packages/shared/src/isbn/scoring.ts`: puntuación, deduplicación, orden y tope de 5 candidatos.
- `packages/shared/src/isbn/rules.ts`: guardado, cambio de ISBN y respuesta obsoleta.
- 36 tests nuevos entre comparación, puntuación, reglas y esquemas.
- Informe `informes/2026-11-30-t2-contratos-comparacion.md`.

### Verificado
- `pnpm --filter @bookvault/shared test`: 54 tests en verde.
- `pnpm test`: 81 tests en verde (54 shared + 27 api).
- `pnpm check` y `pnpm --filter @bookvault/shared build` en verde.

### Pendiente
- T3: entorno (`PROVIDER_TIMEOUT_MS`, `OPEN_LIBRARY_UA`, `GOOGLE_BOOKS_API_KEY`) y middleware de
  validación.

## 2026-11-30 — T1: núcleo ISBN en `@bookvault/shared`

### Añadido
- `packages/shared/src/isbn/checksum.ts`: validación módulo 11/10 y conversión ISBN-10→13.
- `packages/shared/src/isbn/normalize.ts`: limpieza de guiones/espacios, `x` final y ceros a la
  izquierda; devuelve el `isbn13` canónico.
- `packages/shared/src/isbn/isbn.test.ts`: 13 tests de checksum, conversión y normalización.
- Exportaciones nuevas en `packages/shared/src/index.ts`.
- Informe `informes/2026-11-30-t1-nucleo-isbn.md`.

### Verificado
- `pnpm --filter @bookvault/shared test`: 18 tests en verde (5 de salud + 13 de ISBN).
- `pnpm test`: 45 tests en verde (18 shared + 27 api).
- `pnpm check` y `pnpm --filter @bookvault/shared build` en verde.

### Pendiente
- T2: contratos Zod, constantes, similitud, autoría y puntuación.

## 2026-11-30 — spec 002 aprobada y plan/tareas redactados

### Añadido
- `specs/002-isbn/plan.md`: contratos, archivos, lógica pura, algoritmo, decisiones, seguridad y
  estrategia de tests.
- `specs/002-isbn/tasks.md`: 10 tareas de 20–30 minutos con criterio de "hecho cuando".
- Endpoint propuesto `POST /api/isbn/validate`, que cubre los cinco estados incluido `no_isbn`.
- Caché `isbnLookups` con índice único en `isbn13` y TTL de 30 días en `fetchedAt`.

### Actualizado
- `specs/002-isbn/spec.md` pasa a **aprobada**.
- `specs/README.md`, `MEMORY.md`, `HANDOFF.md`, `ROADMAP.md` y `docs/SPEC.md` con el nuevo
  estado.
- Verificación repetida: 32 tests y `pnpm check` en verde; Mongo `healthy`.

### Pendiente
- Aprobar el plan y las tareas; después, implementar T1…T10. Sin código todavía.

## 2026-11-30 — clarificación de la spec 002 (ISBN)

### Decidido
- `verified` exige título con similitud ≥ 0,9 y al menos un autor; año, editorial y colección
  quedan como diferencias informativas.
- `not_found` si al menos un proveedor completó una consulta válida; `503` solo si ninguno pudo.
- Un `503` bloquea el guardado, no asigna estado y pide reintentar.
- Google Books solo se consulta como respaldo de Open Library.
- Elegir un candidato propone título, autoría y portada `https`, recalcula el estado y espera
  confirmación.
- `not_found` se cachea 30 días, sin refresco manual.
- Timeouts de 3 s por proveedor y 8 s total, con consultas secuenciales.
- Solo se aceptan guiones y espacios; el prefijo "ISBN", puntos y barras se rechazan.

### Actualizado
- `specs/002-isbn/spec.md`: requisitos, definiciones y dudas resueltas.
- `MEMORY.md`, `HANDOFF.md`, `ROADMAP.md`, glosario e informe de la spec.

### Pendiente
- Aprobación explícita de la spec; después, plan y tareas. Sin código todavía.

## 2026-11-30 — spec 002 del módulo ISBN (borrador)

### Añadido
- `specs/002-isbn/spec.md`: normalización y checksum ISBN-10/13, `isbn13` canónico, consulta
  solo al enviar el formulario, proveedores Open Library y Google Books, timeout, caché de 30
  días, estados `verified`/`mismatch`/`not_found`/`no_isbn`/`invalid_isbn`, distinción `503`,
  flujo sin ISBN y hasta cinco candidatos puntuados.
- 31 requisitos EARS, casos límite, fuera de alcance, nota de seguridad y 7 dudas abiertas.
- Entrada de `002-isbn` en `specs/README.md` y términos de ISBN en `docs/00_GLOSARIO.md`.
- Informe `informes/2026-11-30-spec-002-isbn.md` con el proceso y las dudas pendientes.

### Actualizado
- `MEMORY.md`, `HANDOFF.md`, `ROADMAP.md` y `docs/SPEC.md` con el estado de la spec 002.
- Verificación repetida: 32 tests en verde, `pnpm check` en verde y Mongo `healthy`.

### Pendiente
- Aprobación de la spec; las dudas se resolvieron en la entrada superior. Todavía no se escribe
  código del módulo ISBN.

## 2026-11-30 — cierre de la base (spec 001 implementada)

### Añadido
- `apps/api/src/main.ts`: arranque *fail-fast*, `trust proxy` en producción y cierre ordenado
  con `SIGTERM`/`SIGINT`.
- Prueba de integración con `mongodb-memory-server` (27 tests de API en total).
- `README.md` raíz con puesta en marcha y comandos.
- Informe `informes/2026-11-30-t2-t7-t10-cierre-base.md`.

### Verificado
- Persistencia real: documento insertado sobrevive a `docker compose restart mongo`.
- `/health` responde `{"status":"ok","db":"up"}` contra el contenedor.
- `/openapi.json` y `/docs/` responden 200 en desarrollo; sin `x-powered-by`.
- `pnpm test` (32), `pnpm check` y `pnpm build` en verde.

### Corregido
- El puerto 27017 vuelve a ocuparse al reiniciar porque el servicio de Windows `MongoDB 9.0`
  arranca solo; el proyecto publica el contenedor en **27018**.

### Cerrado
- Spec `001-base` pasa a `implementada`; las 10 tareas y la validación están marcadas.

## 2026-11-30 — primera sesión de construcción

### Añadido
- Monorepo pnpm con TypeScript estricto, ESLint y Prettier (T1).
- `@bookvault/shared` con esquemas Zod de salud y 5 tests (T3).
- `@bookvault/api`: entorno validado con Zod (T4), conexión con timeout, logger con redacción
  y `AppError` (T5).
- App Express con `/health` inyectable y 200/503 exactos (T6).
- OpenAPI 3.1 generado desde Zod con Swagger solo en desarrollo/test (T8).
- helmet, CORS con callback, rate limit y límite de body (T9).
- Documentación PBL completa (`docs/00…09`, `HANDOFF`, `SPEC`, `ROADMAP`, informes).

### Cambiado
- `pnpm` fijado a 10.34.9 aunque la máquina tenga 12.4.2.
- Plan de OpenAPI anotado como `object` para evitar TS2742.

### Corregido
- `extendZodWithOpenApi` faltante.
- CORS emitiendo cabecera a orígenes ajenos.
- Entorno de Docker: junction colgante, instalación fallida y `PATH` viejo.

### Eliminado
- Plantilla suelta `specs/spec.md` (movida a `docs/templates/spec.md`).

### Pendiente
- T2 (verificación de persistencia), T7 (arranque real) y T10 (cierre).
