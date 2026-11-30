# Informe — Implementación de la spec 003 (catálogo CRUD)

**Fecha:** 30/11/2026 · **Spec:** `003-books` · **Estado:** implementada · **Tests:** 238 en verde

## 1. Qué problema resolvía la tarea

El módulo ISBN ya validaba un libro, pero no existía un catálogo: no se podía guardar, listar,
buscar, abrir, editar ni borrar nada. La spec 003 define ese ciclo de vida y esta sesión lo
implementa completo en la API, incluidas la sinopsis del registro, la unicidad del ISBN y la
revalidación al editar. La interfaz queda para la spec 004.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `packages/shared/src/constants/books.ts` | límites, orden, estados guardables y patrón de id |
| `packages/shared/src/schemas/books.ts` | contratos Zod de libro, resumen, alta, PATCH, listado e id |
| `packages/shared/src/books/search.ts` | normalización de búsqueda y escape de regex |
| `packages/shared/src/books/text.ts` | limpieza de HTML, recorte seguro y sinopsis |
| `packages/shared/src/books/pagination.ts` | metadatos de paginación (`totalPages` 0 si vacío) |
| `packages/shared/src/books/validation.ts` | recálculo de `verified`/`mismatch` sin red |
| `packages/shared/src/schemas/isbn.ts` | `registrySynopsis` opcional y esquemas reutilizables |
| `apps/api/src/modules/books/books.model.ts` | esquema Mongoose, índices y `ensureBookIndexes` |
| `apps/api/src/modules/books/books.repository.ts` | CRUD, filtros, orden, paginación y duplicado |
| `apps/api/src/modules/books/books.service.ts` | validación en servidor, sinopsis, unicidad y reglas |
| `apps/api/src/modules/books/books.controller.ts` | traducción a `201`/`200`/`204` |
| `apps/api/src/modules/books/books.routes.ts` | las cinco rutas y middleware de validación |
| `apps/api/src/shared/validate.ts` | `validateQuery`/`validateParams` y acceso desde `res.locals` |
| `apps/api/src/app.ts` | monta `/api/books` si el service está inyectado |
| `apps/api/src/main.ts` | construye repository/service y asegura índices |
| `apps/api/src/docs/openapi.ts` | cinco operaciones, esquemas y ejemplos |
| `apps/api/src/modules/isbn/*` | sinopsis en proveedores, caché, service y contrato |
| Tests junto al código | schemas/helpers, service, repositorio real, Supertest y OpenAPI |

## 3. Qué se hizo paso a paso y en orden

1. **T1. Contratos y lógica pura.** Test primero en rojo; después constantes, esquemas, búsqueda,
   limpieza de texto, paginación y recálculo. 97 tests en `shared`.
2. **T2. Sinopsis.** Se verificó que `jscmd=data` de Open Library no trae descripción; se añadió
   una petición best-effort a `/isbn/{isbn}.json` y `description` de Google Books. El campo viaja
   como `registrySynopsis`, se cachea y nunca cambia el estado.
3. **T3. Modelo y repositorio.** Colección `books`, índice único parcial de `isbn13`, índices de
   orden y estado; CRUD con `$unset` al quitar el ISBN y error de dominio `DuplicateIsbnError`.
4. **T4. Service de alta.** Validación en servidor, sinopsis del registro, motivo sin ISBN,
   `invalid_isbn` (400), `providers_unavailable` (503) e `isbn_exists` (409) antes y después de
   escribir.
5. **T5. Rutas de alta y consulta.** `validateQuery`/`validateParams` en `res.locals` por el
   getter de Express 5; `POST`, `GET` y `GET /:id` con sobres `{ data }` y `{ data, meta }`.
6. **T6. PATCH.** Parcial con `null` para vaciar; cambio de ISBN revalida y limpia registro y
   sinopsis; mismo ISBN recalcula sin red; quitar ISBN exige motivo.
7. **T7. Borrado.** `204`, `404 book_not_found`, id inválido 400 y ISBN liberado.
8. **T8. OpenAPI.** Cinco operaciones con query, params, cuerpos, ejemplos y errores.
9. **T9. Cableado.** `createApp` y `main.ts`; índices al arrancar y Swagger fuera de producción.
10. **T10. Validación real.** `pnpm test`, `check` y `build`; demo con la API arrancada sobre Mongo
    27018 y verificación con MongoDB MCP.

## 4. Conceptos técnicos que aparecieron

- **Índice único parcial**: exige unicidad solo a los documentos con `isbn13` de tipo string; los
  libros sin ISBN no participan. Al quitarlo se hace `$unset`, nunca se guarda `null`.
- **PATCH con tres estados**: campo ausente = conservar, `null` = vaciar, valor = cambiar. Evita
  que un formulario viejo borre datos.
- **Búsqueda multi-palabra**: todas las palabras deben aparecer, en cualquier orden y campo. Se
  normaliza el texto y se escapa el patrón para que `.*` del usuario no sea una expresión regular.
- **Best-effort**: la sinopsis no puede tumbar una validación; si el proveedor tarda o falla, el
  libro se guarda sin ella.
- **Recálculo local**: cambiar título o autoría con el mismo ISBN reutiliza el registro guardado y
  no gasta red; `checkedAt` no se toca.
- **Express 5**: `req.query` es de solo lectura; el valor validado vive en `res.locals`.

## 5. Comparación mental con Python

- El índice parcial equivale a un `UniqueConstraint` con `WHERE isbn13 IS NOT NULL`.
- El `$and` de varios `$regex` es como `all(re.search(re.escape(t), texto) for t in terminos)`.
- `truncateText` por puntos de código es como `texto[:n]` pero sin partir emojis.
- `PATCH` distingue "no enviado" de `None`, igual que un `dict.get(clave, sentinel)`.
- El single-flight de la caché sigue siendo un `dict` de promesas en vuelo.

## 6. Cómo verificar que funciona

| Comprobación | Resultado |
| --- | --- |
| `pnpm test` | 238 en verde (97 shared + 141 api) |
| `pnpm check` | typecheck + lint en verde |
| `pnpm build` | shared y api compilan |
| Alta con ISBN cacheado | `201 verified`, sinopsis ausente por caché previa |
| Alta sin ISBN | `201 no_isbn`, `isSelfPublished: true`, motivo `old` |
| Duplicado / checksum | `409 isbn_exists` / `400 invalid_isbn` |
| Listado / búsqueda / filtro | metadatos correctos; `pride austen` encuentra el libro; `no_isbn` total 1 |
| PATCH de título | `mismatch` con `checkedAt` intacto |
| Quitar ISBN | `no_isbn` y `isbn13` ausente |
| Borrado | `204` y segundo intento `404`; el ISBN se reutiliza |
| MongoDB MCP | `books` + `isbnLookups`, 2 libros, 4 cachés, 0 `rawPayload` en libros |
| Índices `books` | `isbn13` único parcial, `createdAt`, `validation.status` |
| `pnpm audit` | 6 avisos: 1 alta, 2 críticas y 3 moderadas |

Los dos libros de la demo se han dejado en la base local para que la spec 004 tenga datos con los
que maquetar; la caché de ISBN no se ha modificado.

## 7. Qué queda pendiente y por qué

- **Spec 004**: frontend con tokens, shell, listado, ficha y formulario; consumirá el contrato ya
  probado. No se ha creado `apps/web` porque el proceso no lo pide hasta su spec.
- **Deuda de seguridad**: `zod` (alta) y `vitest`/`@vitest/mocker` (críticas), con el salto a
  zod 4, zod-to-openapi 9 y vitest 5 pendiente de una spec de mantenimiento.
- **Sinopsis en cachés antiguas**: las cuatro entradas de `isbnLookups` son anteriores a T2 y no
  tienen sinopsis; aparecerá al caducar o al consultar un ISBN nuevo. El campo es opcional.
- **Commit**: los cambios quedan sin commitear; el mensaje lo decide el mantenedor.
