# Tareas 003 — Catálogo de libros (CRUD)

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Estado: implementada

Reglas: una tarea cada vez, test primero en rojo, `pnpm test` y `pnpm check` en verde antes de
marcarla, 20–30 min por tarea y ninguna tarea fuera de la spec. Si una tarea se alarga, se parte en
dos antes de seguir.

## Tareas

- [x] **T1. Contratos y lógica pura del catálogo en `shared`.** RF-1…RF-8, RF-10, RF-13,
  RF-19…RF-23, RF-29, RF-36, RF-40, RF-41
  - Hecho cuando: existen las constantes y los esquemas `bookSchema`, `bookSummarySchema`,
    `bookCreateRequestSchema`, `bookUpdateRequestSchema`, `bookListQuerySchema`,
    `bookIdParamSchema` y los sobres de respuesta; alta sin ISBN sin motivo o con ISBN y motivo a
    la vez falla; `PATCH` acepta `null` para vaciar opcionales y rechaza un cuerpo vacío;
    `normalizeSearchText`, `escapeRegex`, `buildPaginationMeta`, `sanitizePlainText`,
    `truncateText` y `recalculateValidation` tienen tests con acentos, HTML, total 0 y diferencias
    de año/editorial; `pnpm --filter @bookvault/shared test` en verde.

- [x] **T2. Sinopsis en el registro ISBN.** RF-9, RF-12
  - Hecho cuando: `ProviderRecord` y la caché `isbnLookups` transportan `synopsis`; Google Books
    mapea `volumeInfo.description`; Open Library enriquece la edición con su descripción sin
    romper la consulta si la petición extra falla o tarda; `verified` y `mismatch` devuelven
    `registrySynopsis` opcional; los fixtures cubren descripción presente, ausente y con HTML; el
    contrato ISBN y sus tests siguen en verde.

- [x] **T3. Modelo `books`, repositorio e índices.** RF-14…RF-23, RF-27, RF-33, RF-37…RF-39
  - Hecho cuando: el modelo declara el índice único parcial `isbn13` (`$type: 'string'`), el
    índice de orden por `createdAt` y el de filtro por estado; el repositorio crea, lee, pagina,
    busca, ordena, actualiza con `$unset` del ISBN y borra; la prueba con `mongodb-memory-server`
    confirma que dos libros sin ISBN conviven, que un ISBN repetido falla con el error de clave
    duplicada y que búsqueda, filtro, orden y paginación devuelven lo esperado.

- [x] **T4. Service de alta.** RF-1…RF-9, RF-12…RF-18
  - Hecho cuando: con repositorio e `isbnService` falsos, el alta cubre `verified`, `mismatch`,
    `not_found`, `no_isbn`, `invalid_isbn` (400) y `providers_unavailable` (503); la sinopsis se
    toma del registro solo si el cliente no envía una, se limpia, se recorta a 4.000 y una vacía
    se guarda como ausente; un título que queda vacío tras limpiar el HTML responde `400`; el ISBN
    duplicado responde `isbn_exists` (409) tanto en la comprobación previa como al chocar el
    índice; identidad, fechas y `searchText` se calculan en el servidor; ningún test hace red real.

- [x] **T5. Middleware, rutas de alta y consulta.** RF-19…RF-26, RF-40, RF-41
  - Hecho cuando: `validateQuery` y `validateParams` validan con los esquemas compartidos y
    guardan el resultado en `res.locals` sin reasignar `req.query` (Express 5); `POST /api/books`,
    `GET /api/books` y `GET /api/books/:id` responden `201`, `200` y `200` con los sobres
    acordados; un id inválido da `400` sin consultar Mongo y uno inexistente `404 book_not_found`;
    Supertest cubre paginación, búsqueda, filtro y montaje condicional en `createApp`.

- [x] **T6. Edición parcial y revalidación.** RF-27…RF-36
  - Hecho cuando: `PATCH` actualiza solo los campos enviados y renueva `updatedAt`; cambiar el
    ISBN descarta el registro anterior y la sinopsis previa (tomando la nueva del registro si
    existe), revalida y responde `400`/`409`/`503` sin tocar el libro si falla; el mismo ISBN con
    otro formato no limpia nada; cambiar título o autoría recalcula el estado con el registro
    almacenado sin llamar al service ISBN; quitar el ISBN exige motivo y guarda `no_isbn`; Supertest
    cubre cada caso.

- [x] **T7. Borrado.** RF-37…RF-39
  - Hecho cuando: `DELETE /api/books/:id` responde `204` sin cuerpo, `404 book_not_found` si no
    existe y `400` con id inválido; borrar no toca `isbnLookups`; el mismo ISBN se puede volver a
    registrar después del borrado; Supertest lo comprueba.

- [x] **T8. OpenAPI del catálogo.** Contrato, RF-41
  - Hecho cuando: `/openapi.json` incluye las cinco operaciones de `/api/books` con params, query,
    cuerpos, sobres y respuestas `200`/`201`/`204`/`400`/`404`/`409`/`429`/`503`; los esquemas se
    reutilizan desde `@bookvault/shared` sin escribirlos a mano; el endpoint ISBN documenta
    `registrySynopsis`; los ejemplos no tienen datos personales; el test de OpenAPI comprueba
    rutas, parámetros y códigos.

- [x] **T9. Cableado y arranque.** RF-15, RF-19
  - Hecho cuando: `createApp` monta `/api/books` solo con el service inyectado; `main.ts` crea el
    repositorio, el service y asegura los índices de `books` al arrancar; con `NODE_ENV=production`
    Swagger sigue desactivado; `pnpm --filter @bookvault/api test` y `check` en verde.

- [x] **T10. Validación manual y cierre.** Todos
  - Hecho cuando: `pnpm test`, `pnpm check` y `pnpm build` están en verde; la demo con la API
    arrancada cubre crear `verified`, crear sin ISBN, listar, buscar, abrir, editar ISBN, borrar y
    volver a usar el ISBN; MongoDB MCP confirma la colección `books`, el índice único parcial y la
    ausencia de `rawPayload`; el flujo de proveedor caído responde `503`; `MEMORY.md`,
    `HANDOFF.md`, `ROADMAP.md`, el changelog, la spec 002 y el informe quedan actualizados; los
    cambios se dejan sin commitear.

## Validación

- [x] `pnpm test` y `pnpm check` en verde en los paquetes afectados.
- [x] `pnpm build` sin errores.
- [x] OpenAPI actualizado y `/openapi.json` válido.
- [x] Verificación con MongoDB MCP (esta spec no tiene UI; Chrome DevTools no aplica).
- [x] Spec, `MEMORY.md` y `HANDOFF.md` actualizados; cambios sin commitear.
