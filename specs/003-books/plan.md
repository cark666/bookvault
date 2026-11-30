# Plan 003 — Catálogo de libros (CRUD)

Spec: [spec.md](./spec.md) · Estado: aprobada

## Alcance

Cubre RF-1 a RF-41: contratos compartidos, colección `books`, alta con validación en servidor,
sinopsis tomada del registro, listado paginado con búsqueda y filtro, ficha, edición parcial con
revalidación y borrado permanente. Incluye la extensión de la spec 002 para transportar
`registrySynopsis` desde los proveedores hasta el libro.

No incluye interfaz (spec 004), autenticación, importación/exportación, papelera, bloqueo optimista
ni despliegue.

Orden de trabajo: `packages/shared` → extensión del módulo ISBN → OpenAPI → modelo y repositorio →
service → rutas y controladores → cableado → documentación y validación.

## Fronteras con otras specs

- **Spec 002**: se amplía el contrato de `POST /api/isbn/validate` con `registrySynopsis` opcional.
  No cambia ningún estado ni la comparación; la sinopsis es informativa. El campo se persiste en
  `isbnLookups` y caduca con la caché.
- **Spec 004**: consume el contrato de esta spec. Ningún endpoint de la 003 llama a proveedores
  desde el navegador ni acepta estados de validación del cliente.
- **Rate limit**: se mantiene el global de 100/min; no se añade límite propio a las escrituras.

## Contratos y datos

### `packages/shared`

Constantes nuevas en `constants/books.ts`:

- `BOOK_PAGE_DEFAULT = 20`, `BOOK_PAGE_MAX = 100`.
- `BOOK_MAX_TITLE_LENGTH = 300`, `BOOK_MAX_AUTHORS = 20`, `BOOK_MAX_AUTHOR_LENGTH = 200`.
- `BOOK_MAX_PUBLISHER_LENGTH = 200`, `BOOK_MAX_SYNOPSIS_LENGTH = 4000`.
- `BOOK_MAX_SYNOPSIS_INPUT_LENGTH = 20000`: tope de entrada; el service recorta a 4.000 antes de
  guardar.
- `BOOK_MAX_SEARCH_LENGTH = 100`.
- `BOOK_DEFAULT_SORT = 'created_desc'` y `BOOK_SORT_VALUES` (`created_desc`, `created_asc`,
  `title_asc`, `title_desc`, `year_desc`, `year_asc`).
- `SAVED_VALIDATION_STATUSES = ['verified', 'mismatch', 'not_found', 'no_isbn']`.
- `BOOK_ID_PATTERN` para el `ObjectId` hexadecimal de 24 caracteres.

Esquemas nuevos en `schemas/books.ts`:

- `bookValidationSchema`: unión discriminada por `status` con `checkedAt`.
  - `verified` / `mismatch`: además `registryTitle`, `registryAuthors`, `registrySynopsis?` y
    `differences`.
  - `not_found` / `no_isbn`: solo `status` y `checkedAt`; `no_isbn` se completa con
    `noIsbnReason` e `isSelfPublished` en el libro.
- `bookSchema`: `{ id; title; authors; synopsis?; isbn13?; publishedYear?; publisher?; coverUrl?;
  validation; isSelfPublished?; noIsbnReason?; createdAt; updatedAt }`. La sinopsis guardada se
  limita a 4.000 caracteres.
- `bookSummarySchema`: `{ id; title; authors; isbn13?; publishedYear?; publisher?; coverUrl?;
  validation: { status }; createdAt; updatedAt }`. Sin sinopsis ni registro para que el listado no
  crezca.
- `bookCreateRequestSchema`: `title` obligatorio, `authors` con valor por defecto `[]`, `synopsis`
  opcional (entrada hasta 20.000), `isbn` opcional, `publishedYear`, `publisher`, `coverUrl`
  (`https`), `noIsbnReason`. Estricto y con la misma exclusión mutua que
  `isbnValidateRequestSchema`: sin ISBN exige motivo y con ISBN prohíbe motivo.
- `bookUpdateRequestSchema`: todos los campos opcionales; `isbn`, `synopsis`, `publishedYear`,
  `publisher`, `coverUrl` y `noIsbnReason` admiten `null` para vaciar; `title` y `authors` no.
  Reglas: `isbn: null` exige motivo; ISBN presente prohíbe motivo; cuerpo vacío es
  `validation_error`.
- `bookListQuerySchema`: `page` y `limit` coercionados a entero (`1..` y `1..100`), `q` recortado a
  100, `status` entre los cuatro estados guardables y `sort` entre los seis valores.
- `bookIdParamSchema`: `id` con `BOOK_ID_PATTERN`.
- `bookResponseEnvelopeSchema` (`{ data: bookSchema }`) y `bookListResponseSchema`
  (`{ data: bookSummarySchema[]; meta: { page; limit; total; totalPages } }`).

Extensión del contrato ISBN:

- `isbnValidateResponseSchema` (`verified` y `mismatch`) añade `registrySynopsis?: string` con
  `BOOK_MAX_SYNOPSIS_LENGTH`. `not_found`, candidatos y `no_isbn` no cambian.
- `ProviderRecord` gana `synopsis?: string` (tipo del API, no compartido).

Funciones puras nuevas en `books/`:

- `normalizeSearchText(value)`: NFD, sin diacríticos, minúsculas, no alfanumérico → espacio,
  espacios colapsados y recorte. Reutiliza el criterio de `normalizeText` de la spec 002.
- `buildBookSearchText({ title, authors, isbn13? })`: une los campos normalizados.
- `escapeRegex(value)`: escapa metacaracteres para no interpretar la búsqueda como patrón.
- `buildPaginationMeta(total, page, limit)`: `totalPages = 0` con total 0; si no,
  `Math.ceil(total / limit)`.
- `sanitizePlainText(value)`: decodifica entidades básicas, elimina etiquetas HTML, colapsa
  espacios y recorta. Se aplica a título, editorial y sinopsis.
- `truncateText(value, max)`: recorta por puntos de código (no rompe pares surrogados).
- `recalculateValidation(validation, title, authors)`: usa `classifyRecord` contra
  `registryTitle`/`registryAuthors`, sustituye solo las diferencias de `title` y `authors` y
  conserva las de `year`/`publisher` y el `checkedAt` original. Si no hay registro, devuelve la
  validación tal cual.

### OpenAPI

- `POST /api/books` → `201` con `{ data: Book }`; `400` (`validation_error`, `invalid_isbn`),
  `409` (`isbn_exists`), `429`, `503` (`providers_unavailable`).
- `GET /api/books` → `200` con `{ data: BookSummary[], meta }`; `400` por query inválida y `429`.
- `GET /api/books/{id}` → `200`, `400` (id inválido), `404` (`book_not_found`), `429`.
- `PATCH /api/books/{id}` → `200`; `400`, `404`, `409`, `429`, `503`.
- `DELETE /api/books/{id}` → `204`; `400`, `404`, `429`.
- Se documentan página, límite, búsqueda, estado y orden con sus valores por defecto, y los
  ejemplos usan libros ficticios sin datos personales.
- `POST /api/isbn/validate` añade `registrySynopsis` al esquema y a los ejemplos de `verified` y
  `mismatch`.

### MongoDB

- Colección nueva `books`, sin migración: nace vacía.
- Campos: `title`, `authors`, `synopsis`, `isbn13`, `publishedYear`, `publisher`, `coverUrl`,
  `searchText`, `validation` (`status`, `checkedAt`, `registryTitle`, `registryAuthors`,
  `registrySynopsis`, `differences`), `isSelfPublished`, `noIsbnReason`, `createdAt`, `updatedAt`.
- `searchText` es interno, se calcula en el service y no se devuelve nunca.
- Índices:
  - `{ isbn13: 1 }` único y parcial con `partialFilterExpression: { isbn13: { $type: 'string' } }`.
    Al quitar un ISBN se hace `$unset`, nunca se guarda `null`, para que el índice parcial no
    bloquee varios libros sin ISBN.
  - `{ createdAt: -1, _id: -1 }` para el orden por defecto.
  - `{ 'validation.status': 1, createdAt: -1 }` para el filtro por estado.
- `ensureBookIndexes()` idempotente, llamada al arrancar igual que la caché ISBN.
- La búsqueda se resuelve en Mongo con un `$regex` escapado sobre `searchText`; para 1.000 libros
  es suficiente y no se trae la colección al proceso.
- `ordenDe(sort)` traduce el orden a campos de Mongo: fecha de alta, título o año. Los órdenes por
  título usan `collation: { locale: 'es', strength: 2 }` para que mayúsculas y acentos no alteren
  el alfabeto.

## Archivos y responsabilidades

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `packages/shared/src/constants/books.ts` | límites, orden, estados y patrón de id | RF-19…RF-23, RF-40 |
| `packages/shared/src/schemas/books.ts` | contratos Zod de libro, alta, edición, listado e id | RF-1…RF-8, RF-19…RF-34, RF-40 |
| `packages/shared/src/books/search.ts` | normalización de búsqueda y escape de regex | RF-21 |
| `packages/shared/src/books/text.ts` | limpieza y recorte de texto libre | RF-10, RF-13 |
| `packages/shared/src/books/pagination.ts` | metadatos de paginación | RF-19, RF-20 |
| `packages/shared/src/books/validation.ts` | recálculo sin red del estado | RF-29 |
| `packages/shared/src/schemas/isbn.ts` | `registrySynopsis` opcional en la respuesta | RF-9, RF-12 |
| `packages/shared/src/index.ts` | exportaciones nuevas | Contrato |
| `apps/api/src/modules/isbn/providers/provider.ts` | `synopsis` en `ProviderRecord` | RF-9 |
| `apps/api/src/modules/isbn/providers/google-books.ts` | mapea `volumeInfo.description` | RF-9 |
| `apps/api/src/modules/isbn/providers/open-library.ts` | enriquece la edición con su descripción, sin romper la consulta si falla | RF-9 |
| `apps/api/src/modules/isbn/isbn.model.ts` | guarda `synopsis` en los registros de la caché | RF-9 |
| `apps/api/src/modules/isbn/isbn.repository.ts` | lee y escribe `synopsis` en la caché | RF-9 |
| `apps/api/src/modules/isbn/isbn.service.ts` | propaga `registrySynopsis` al resultado | RF-9, RF-12 |
| `apps/api/src/shared/validate.ts` | `validateQuery` y `validateParams` sobre `res.locals` (Express 5 no permite reasignar `req.query`) | RF-20, RF-26 |
| `apps/api/src/modules/books/books.model.ts` | esquema Mongoose, índices y `ensureBookIndexes` | RF-14, RF-15, RF-17 |
| `apps/api/src/modules/books/books.repository.ts` | CRUD, filtros, orden, paginación y error de ISBN duplicado; único que toca el modelo | RF-14…RF-23, RF-27…RF-33, RF-37…RF-39 |
| `apps/api/src/modules/books/books.service.ts` | validación en servidor, sinopsis, unicidad, revalidación y borrado | RF-1…RF-18, RF-27…RF-39 |
| `apps/api/src/modules/books/books.controller.ts` | traduce a `201`/`200`/`204`; sin reglas de negocio | Contrato |
| `apps/api/src/modules/books/books.routes.ts` | rutas, middleware de validación y montaje | RF-19…RF-26 |
| `apps/api/src/app.ts` | monta `/api/books` si el service está inyectado | RF-19, RF-27 |
| `apps/api/src/main.ts` | construye repositorio y service, asegura índices | RF-15 |
| `apps/api/src/docs/openapi.ts` | registra las cinco operaciones y los esquemas | Contrato |
| Tests junto al código | unitarios, repositorio en memoria, Supertest y OpenAPI | Todos |

## Lógica pura

- `normalizeSearchText(value: string): string` → texto comparable; `"Cien años"` y `"cien anos"`
  producen el mismo valor.
- `escapeRegex(value: string): string` → patrón literal seguro.
- `buildBookSearchText(book)` → `searchText` con título, autoría e ISBN.
- `buildPaginationMeta(total, page, limit)` → `{ page, limit, total, totalPages }`.
- `sanitizePlainText(value: string): string` → texto sin HTML ni entidades, con espacios
  colapsados. El service lo aplica a título, autoría, editorial y sinopsis; si el título queda
  vacío tras limpiarlo, responde `validation_error`.
- `truncateText(value: string, max: number): string` → recorte seguro; la sinopsis se guarda
  recortada a 4.000.
- `recalculateValidation(validation, title, authors)` → validación con el estado recalculado.
- Helpers de decisión del service (puros y testeables sin Mongo): `resolveValidation`,
  `resolveSynopsis` y `resolveSearchText`.
- `hoy` siempre es un parámetro (`now: () => Date`) para que las fechas sean deterministas en los
  tests.

## Algoritmo (pseudocódigo)

### Alta

```
datos = limpiar(body)                            # texto sin HTML, recortes
si body.isbn:
  normalizado = normalizeIsbn(body.isbn)
  si no normalizado: 400 invalid_isbn
  si existe otro libro con isbn13: 409 isbn_exists
  resultado = isbnService.validate({ isbn, title, authors, publishedYear, publisher })
  si invalid_isbn: 400
  si providers_unavailable: 503
  validación = foto(resultado)                    # estado, registro, sinopsis, diferencias, checkedAt
  sinopsis = datos.sinopsis ?? resultado.registrySynopsis
si no body.isbn:
  validación = { status: 'no_isbn', checkedAt: hoy }
  isSelfPublished = true; noIsbnReason = motivo
  sinopsis = datos.sinopsis
libro = repository.create({ ...datos, isbn13, sinopsis, searchText, validación })
si choca el índice único: 409 isbn_exists        # dos altas simultáneas
201 con { data: libro }
```

### Edición (PATCH)

```
actual = repository.findById(id) o 404
nextIsbn = 'isbn' in body ? (body.isbn === null ? ausente : normalize(body.isbn)) : actual.isbn13
si 'isbn' in body y body.isbn !== null y no normaliza: 400 invalid_isbn

si nextIsbn vacío:
  motivo obligatorio (si no, 400)
  validación = { status: 'no_isbn', checkedAt: hoy }
  isSelfPublished = true; noIsbnReason = motivo
  limpiar registro anterior
  sinopsis = 'synopsis' in body ? body.synopsis : actual.sinopsis
si no:
  si nextIsbn != actual.isbn13:
    si existe otro libro con nextIsbn: 409 isbn_exists
    revalidar con título/autoría/año/editorial resultantes; 400/503 si falla
    sinopsis = 'synopsis' in body ? body.sinopsis : nueva registrySynopsis
    validación = foto nueva
    limpiar noIsbnReason e isSelfPublished
  si nextIsbn == actual.isbn13:
    si cambian título o autoría y hay registro: validación = recalculateValidation(...)
    sinopsis = 'synopsis' in body ? body.synopsis : actual.sinopsis

actualizar solo los campos enviados; renovar updatedAt
409 si el índice único choca al escribir
200 con { data: libro }
```

### Listado

```
query = validar({ page = 1, limit = 20, q?, status?, sort = 'created_desc' })
filtro = {}
termino = normalizeSearchText(q ?? '')
si termino no vacío: filtro.searchText = { $regex: escapeRegex(termino) }
si status: filtro['validation.status'] = status
total = countDocuments(filtro)
items = find(filtro).collation(collationDe(sort)).sort(ordenDe(sort))
              .skip((page - 1) * limit).limit(limit)
200 con { data: resúmenes, meta: buildPaginationMeta(total, page, limit) }
```

### Borrado

```
eliminado = repository.delete(id)
si no eliminado: 404 book_not_found
204 sin cuerpo                                   # el ISBN queda libre para volver a registrarse
```

## Interfaz

Solo API; la UI llega en la spec 004.

| Operación | Éxito | Errores |
| --- | --- | --- |
| `POST /api/books` | `201 { data }` | `400` validación/ISBN inválido, `409` ISBN repetido, `429`, `503` |
| `GET /api/books` | `200 { data, meta }` | `400` query inválida, `429` |
| `GET /api/books/{id}` | `200 { data }` | `400` id inválido, `404`, `429` |
| `PATCH /api/books/{id}` | `200 { data }` | `400`, `404`, `409`, `429`, `503` |
| `DELETE /api/books/{id}` | `204` | `400`, `404`, `429` |

- Cuerpo de error uniforme `{ error: { code, message, details? } }`.
- Valores por defecto del listado: `page=1`, `limit=20`, `sort=created_desc`.
- Los resúmenes del listado no incluyen sinopsis ni el detalle del registro.

## Decisiones y alternativas descartadas

| Decisión | Por qué | Alternativa descartada |
| --- | --- | --- |
| Solo API en la 003 | El mantenedor separa contrato y pantallas; la 004 consume un contrato estable | CRUD y UI en la misma spec: demasiado alcance y más de 10 tareas |
| Alta y edición revalidan en el servidor | RF-7: el cliente no decide el estado; se reutiliza el service de la 002 | Confiar en el estado del formulario: manipulable y duplicaría reglas |
| Unicidad con índice único parcial | Garantiza RF-15 incluso con dos altas simultáneas | Solo comprobar antes de escribir: carrera entre peticiones |
| `$unset` al quitar el ISBN | El índice parcial `$type: 'string'` no debe contar los libros sin ISBN | Guardar `null`: ocupa el índice y rompe la unicidad múltiple |
| PATCH parcial con `null` para vaciar | Evita sobrescribir con datos obsoletos y distingue "no enviado" de "vaciar" | PUT completo: un formulario viejo borraría cambios |
| Búsqueda por `searchText` normalizado con regex escapado | Cumple RF-21 sin motor externo y sin inyección de patrones | `$text`: no ignora acentos ni permite coincidencias parciales |
| Orden por defecto `createdAt` descendente | Decisión del mantenedor: ver antes lo último añadido | Orden por título: descartado en la clarificación |
| Resumen sin sinopsis en el listado | Mantiene el payload pequeño con 100 libros por página | Devolver el libro completo: hasta 400 KB por página |
| Sinopsis desde el registro, editable y no bloqueante | Si el proveedor o el enriquecimiento fallan, el libro se guarda igual | Rechazar el alta sin sinopsis o consultar proveedores al leer |
| Descartar la sinopsis al cambiar el ISBN | Evita mostrar la sinopsis de otra edición | Conservarla: puede describir el libro equivocado |
| Recálculo local al cambiar título o autoría | RF-29 evita una llamada de red innecesaria | Revalidar siempre contra proveedores: más lento y sujeto a caídas |
| Rate limit global sin límite de escrituras | Decisión del mantenedor; una sola biblioteca | Límite propio: configuración y tests sin beneficio real |
| Candidatos de `not_found` fuera de la ficha | La spec 002 ya prohíbe guardar candidatos descartados | Guardarlos: duplica la caché y crece el documento |

## Seguridad (OWASP)

- **A01**: sin autorización por diseño (biblioteca única); los endpoints no aceptan `ownerId` ni
  exponen `searchText`, `rawPayload` ni datos internos.
- **A02**: no hay secretos nuevos; la sinopsis no se registra en logs.
- **A03**: body, query y params se validan con Zod; la búsqueda se normaliza y se escapa antes de
  construir el `$regex`; no se usa `$where` ni se interpreta texto como consulta.
- **A04**: límite de body existente, paginación con máximo de 100, búsqueda de 100 caracteres,
  sinopsis de 4.000 y timeout de proveedores intacto.
- **A05/A07**: helmet, CORS restringido, Swagger fuera de producción y rate limit global.
- **A09**: logs con operación, id y resultado; ni cuerpos completos ni sinopsis.
- **A10**: solo se acepta `coverUrl` con `https`; los proveedores siguen con URLs fijas y
  `redirect: 'error'`.
- **Errores**: `AppError` y handler global; nunca se filtra el error de Mongoose ni la traza.

## Estrategia de tests

- **`packages/shared`**: esquemas de alta/edición/listado con casos válidos e inválidos (ISBN y
  motivo excluyentes, `null` para vaciar, página y límite fuera de rango, `coverUrl` `http`);
  búsqueda con acentos, mayúsculas y signos; escape de regex; paginación con total 0; limpieza de
  HTML y recorte; recálculo de validación conservando diferencias de año y editorial; sinopsis
  opcional en la respuesta ISBN.
- **API, unitarios**: service con repositorio e `isbnService` falsos; alta `verified`, `mismatch`,
  `not_found`, `no_isbn`, `invalid_isbn` y `providers_unavailable`; sinopsis del registro y manual;
  ISBN duplicado en la comprobación previa y en el índice; PATCH de cada grupo de campos; cambio de
  ISBN con y sin sinopsis nueva; mismo ISBN con otro formato; recálculo sin red; quitar ISBN con y
  sin motivo; borrado inexistente.
- **API, integración**: repositorio con `mongodb-memory-server`: índice único parcial (varios libros
  sin ISBN y uno repetido falla), búsqueda sin acentos, filtro por estado, orden por defecto y
  alternativo, paginación, `$unset` del ISBN y borrado.
- **API, Supertest**: las cinco operaciones con sus códigos, el sobre `{ data, meta }`, los errores
  `400`/`404`/`409`/`503` y que `/health` y el endpoint ISBN siguen funcionando.
- **OpenAPI**: las cinco rutas, los parámetros, los esquemas y las respuestas documentadas.
- Sin dependencias nuevas; ningún test hace red real.

## Riesgos y pendientes

- **Latencia del enriquecimiento de Open Library**: pedir la descripción de la edición añade una
  petición por ISBN no cacheado. Se ejecuta con el timeout de proveedor, es best-effort y un fallo
  no cambia el estado. Si molesta, se puede desactivar con una constante sin tocar contratos.
- **`$regex` sin índice**: con 1.000 libros cumple el objetivo de 300 ms; si el catálogo crece
  mucho, se valorará un índice de prefijos o un motor de búsqueda en otra spec.
- **Express 5**: `req.query` es de solo lectura; el valor validado vive en `res.locals` y los
  controladores lo leen con un helper tipado.
- **Cambio de contrato de la 002**: `registrySynopsis` obliga a actualizar su OpenAPI, sus tests y
  su documentación; la spec 002 lo recogerá como revisión de la 003.
- **Caché previa**: las entradas de `isbnLookups` sin `synopsis` siguen siendo válidas; el campo es
  opcional y no fuerza invalidación.
- **Depende del mantenedor**: aprobar este plan y las tareas antes de escribir código.
