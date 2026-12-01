# Plan 007 — Notas y estado de lectura

Spec: [spec.md](./spec.md) · Estado: aprobada · Implementación: pendiente

## Alcance

Cubre los RF de la spec 007 en este orden: contrato compartido, persistencia, servicio, OpenAPI,
formulario, botón rápido del listado, filtro de lectura, ficha y verificación. No toca proveedores,
validación ISBN, caché ni descubrimiento.

La implementación se hará cuando el mantenedor cierre el trabajo pendiente de la spec 006 y decida
empezar la 007. El repositorio tiene cambios sin commitear de la 006: antes de tocar código hay que
partir de un árbol limpio o de una copia de seguridad explícita.

## Contratos y datos

### `packages/shared`

- `constants/books.ts`:
  - `BOOK_MAX_NOTES_LENGTH = 4000`.
  - `BOOK_MAX_NOTES_INPUT_LENGTH = 20000`.
  - `BOOK_READ_FILTERS = ['read', 'unread'] as const`.
  - `type BookReadFilter = (typeof BOOK_READ_FILTERS)[number]`.
- `books/text.ts`:
  - `normalizeNotesText(value: string | undefined): string | undefined`.
  - Saneador interno que elimina `<script>`/`<style>`, etiquetas y entidades, normaliza `\r\n` a
    `\n`, recorta espacios por línea, colapsa más de dos saltos seguidos, limpia extremos y
    trunca a `BOOK_MAX_NOTES_LENGTH` por puntos de código.
- `schemas/books.ts`:
  - `bookSchema`: `notes: z.string().trim().min(1).max(BOOK_MAX_NOTES_LENGTH).optional()` e
    `isRead: z.boolean()`.
  - `bookSummarySchema`: `isRead: z.boolean()`; sin `notes`.
  - `bookCreateRequestSchema`: `notes` con el patrón de entrada de la sinopsis (`''` pasa a
    `undefined`, máximo 20.000) e `isRead: z.boolean().default(false)`.
  - `bookUpdateRequestSchema`: `notes` nullable (`''` pasa a `null`) e `isRead: z.boolean().optional()`
    **sin `default`**: ausente significa “no cambiar”.
  - `bookListQuerySchema`: `read: z.enum(BOOK_READ_FILTERS).optional()`.
  - Tipos exportados: `Book`, `BookSummary`, `BookCreateRequest`, `BookUpdateRequest`,
    `BookListQuery` y `BookReadFilter`.

### OpenAPI

- Alta: ejemplo y descripción con `notes` e `isRead`.
- PATCH: ejemplo `{ isRead: true }` y ejemplo de notas; documenta que `notes: null` las borra y que
  `isRead` ausente no cambia.
- Ficha: `notes` e `isRead` en `BookResponse`.
- Listado: `isRead` en cada elemento del resumen y parámetro `read=read|unread` en la query.
- Errores existentes (`400`, `404`, `429`, `503`) se mantienen; `isRead` inválido es `400`.

### MongoDB

- `books` añade `notes: String` e `isRead: Boolean` con `default: false`.
- Sin colecciones nuevas, sin índices nuevos y sin migración destructiva.
- `toRecord()` normaliza `document.isRead ?? false`; así un documento antiguo cumple el contrato y
  el esquema Zod estricto no falla.
- El filtro `read=read|unread` se traduce a `isRead: true|false`. Es de baja cardinalidad; para una
  biblioteca personal no necesita índice.

## Archivos y responsabilidades

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `packages/shared/src/constants/books.ts` | Límites de notas y valores del filtro | RF-3, RF-18 |
| `packages/shared/src/books/text.ts` | Normalizar notas conservando párrafos | RF-1, RF-4 |
| `packages/shared/src/books/text.test.ts` | Casos de texto, HTML, párrafos y límites | RF-1, RF-3, RF-4 |
| `packages/shared/src/schemas/books.ts` | Contrato de libro, alta, edición y query | RF-1–RF-3, RF-8–RF-10, RF-18, RF-23 |
| `packages/shared/src/schemas/books.test.ts` | Validación estricta y valores por defecto | RF-3, RF-8, RF-9, RF-23 |
| `apps/api/src/modules/books/books.model.ts` | Campos `notes` e `isRead` | RF-8, RF-25 |
| `apps/api/src/modules/books/books.repository.ts` | Registro, escritura, `unset` y filtro | RF-5, RF-8, RF-10, RF-18, RF-25 |
| `apps/api/src/modules/books/books.service.ts` | Alta, edición parcial, resumen y ficha | RF-1, RF-5, RF-6, RF-9–RF-16 |
| `apps/api/src/modules/books/books.service.test.ts` | Reglas de servicio y conservación al cambiar ISBN | RF-1–RF-16 |
| `apps/api/src/modules/books/books.routes.test.ts` | Contrato HTTP y errores | RF-23, RF-24 |
| `apps/api/src/modules/books/books.repository.integration.test.ts` | Persistencia y documento antiguo | RF-8, RF-25 |
| `apps/api/src/docs/openapi.ts` | Documentación y ejemplos | RF-23, RF-24 |
| `apps/api/src/docs/openapi.test.ts` | Esquemas y parámetros publicados | RF-23 |
| `apps/web/src/features/books/form/form-values.ts` | Valores iniciales y desde el libro | RF-26 |
| `apps/web/src/features/books/form/form-values.test.ts` | Ida y vuelta de valores | RF-26 |
| `apps/web/src/features/books/form/payload.ts` | Diff de `notes` e `isRead` | RF-5, RF-10 |
| `apps/web/src/features/books/form/payload.test.ts` | Borrar notas, cambiar leído y no-op | RF-5, RF-10 |
| `apps/web/src/features/books/form/book-form.tsx` | Textarea y switch | RF-26 |
| `apps/web/src/features/books/form/read-field.tsx` | Interruptor de lectura reutilizable | RF-26 |
| `apps/web/src/features/books/form/read-field.module.css` | Estilos con tokens | RF-26, RF-32 |
| `apps/web/src/features/books/form/book-form.module.css` | Contador y disposición | RF-26, RF-33 |
| `apps/web/src/features/books/form/book-form.test.tsx` | Alta y edición con los campos nuevos | RF-26 |
| `apps/web/src/features/books/form/form-page.test.tsx` | PATCH con solo lo modificado | RF-5, RF-10 |
| `apps/web/src/features/books/use-books.ts` | Mutación optimista de lectura | RF-11–RF-13 |
| `apps/web/src/features/books/list/read-toggle.tsx` | Botón por fila y estados | RF-29–RF-31 |
| `apps/web/src/features/books/list/read-toggle.module.css` | Objetivo táctil y responsive | RF-29, RF-33 |
| `apps/web/src/features/books/list/read-toggle.test.tsx` | Teclado, `aria-pressed`, error y rollback | RF-12, RF-13, RF-29 |
| `apps/web/src/features/books/list/book-row.tsx` | Integra el botón sin disparar la ficha | RF-31 |
| `apps/web/src/features/books/list/book-row.module.css` | Ajuste de la fila | RF-33 |
| `apps/web/src/features/books/list/list-query.ts` | Parseo y serialización de `read` | RF-18–RF-20 |
| `apps/web/src/features/books/list/list-query.test.ts` | URL, valores inválidos y filtros activos | RF-18–RF-20 |
| `apps/web/src/features/books/list/list-controls.tsx` | Selector “Lectura” | RF-17 |
| `apps/web/src/features/books/list/list-page.tsx` | Cambio de filtro y anuncio de lectura | RF-17–RF-22, RF-30 |
| `apps/web/src/features/books/list/list-page.test.tsx` | Filtro, anuncio y estados | RF-17–RF-22, RF-30 |
| `apps/web/src/features/books/books.api.ts` | Enviar `read` en el listado | RF-18 |
| `apps/web/src/features/books/books.api.test.ts` | Query con y sin filtro | RF-18 |
| `apps/web/src/features/books/detail/detail-page.tsx` | Notas y estado de lectura | RF-7, RF-27, RF-28 |
| `apps/web/src/features/books/detail/detail-page.module.css` | Estilos de la sección | RF-27, RF-32 |
| `apps/web/src/features/books/detail/detail-page.test.tsx` | Notas presentes, ausentes y leído | RF-7, RF-27, RF-28 |

## Lógica pura

- `normalizeNotesText(value)`:
  - `undefined` → `undefined`.
  - Elimina bloques de script/style y etiquetas.
  - Decodifica entidades básicas.
  - Normaliza `\r\n` y `\r` a `\n`.
  - Recorta espacios al final de cada línea y colapsa tres o más saltos a dos.
  - Limpia extremos, trunca a `BOOK_MAX_NOTES_LENGTH` por puntos de código y devuelve `undefined`
    si queda vacío.
- `BOOK_READ_FILTERS` y `BookReadFilter`: una sola fuente para API, OpenAPI y web.
- `toUpdateRequest(initialBook, values)`:
  - `notes` se compara con `initialBook.notes ?? null`; si difiere, se envía el texto o `null`.
  - `isRead` se compara con `initialBook.isRead`; si difiere, se envía el booleano.
  - Si no hay ningún cambio, devuelve `null` y no se hace `PATCH`.
- `parseListSearchParams` / `toListSearchParams`:
  - `read` se valida contra `BOOK_READ_FILTERS`; un valor inválido se descarta.
  - Se serializa solo si no es “todos”.
  - `hasActiveFilters` incluye `query.read`.

## Algoritmo (pseudocódigo)

```
create(request):
  notes = normalizeNotesText(request.notes)
  isRead = request.isRead ?? false
  validation = resolver ISBN o no_isbn como hoy
  record = repository.create({ ..., notes?, isRead, validation, searchText })
  return toBook(record)

update(id, request):
  current = repository.findById(id) o book_not_found
  notes = hasKey(request, 'notes')
    ? normalizeNotesText(request.notes ?? undefined)
    : current.notes
  isRead = hasKey(request, 'isRead') ? request.isRead : current.isRead
  ...
  if notes: set.notes = notes; else unset('notes')
  if isRead !== current.isRead: set.isRead = isRead
  updated = repository.update(id, { set, unset })
  return toBook(updated)

list(query):
  filter = buildFilter(query)   // q, status y read
  page = repository.findPage({ ...query })
  return { data: page.items.map(toBookSummary), meta }

toggleRead(id, isRead):
  PATCH /api/books/:id { isRead }
  onMutate: cancela queries, guarda snapshot y pinta el cambio optimista
  onError: restaura el snapshot y muestra error
  onSuccess: escribe la ficha devuelta en caché
  onSettled: invalida los listados para reconciliar
```

## Interfaz

- **Alta y edición**: después de Sinopsis, `textarea` de Notas con `rows={5}`, `maxLength` de 4.000,
  ayuda “Se guarda como texto plano; los saltos de párrafo se conservan”, contador y error del
  campo. Después, un switch “Leído” con ayuda “Puedes cambiarlo también desde la biblioteca”.
- **Listado**: en cada fila, botón con icono y texto “Leído”/“Pendiente”, `aria-pressed`, nombre
  accesible con el título, deshabilitado mientras guarda y error en línea si falla. No navega.
- **Filtro**: select “Lectura” con “Todos”, “Leídos” y “Pendientes”, junto a Estado y Orden.
  Cambiarlo vuelve a la página 1, actualiza la URL y se anuncia el resultado de la consulta.
- **Ficha**: sección “Notas” con párrafos y estado de lectura en la cabecera o en los metadatos; sin
  botón.
- **Estados**: se mantienen carga, vacío, sin resultados, error y reintento. El filtro sin
  resultados usa “Limpiar filtros”, no el estado de biblioteca vacía.
- **Responsive**: el botón y el selector caben a 375 px; la fila se apila como hoy y no hay scroll
  horizontal a 1280 px.
- **Tokens**: sin hex, tamaños ni espaciados sueltos; foco visible y `prefers-reduced-motion`.

## Decisiones y alternativas descartadas

| Decisión | Por qué | Alternativa descartada |
| --- | --- | --- |
| `notes` como texto libre opcional | Es lo que pide el usuario y no contamina la validación | Etiquetas o listas: más estructura y otra spec |
| Conservar párrafos | Unas notas sin párrafos se leen peor | Reutilizar el colapsado de la sinopsis |
| `isRead` booleano | Modelo mínimo y suficiente | `readingStatus` con “leyendo”: estados que nadie pidió |
| Reutilizar `PATCH /api/books/:id` | Ya es parcial y valida la frontera | Endpoint `PATCH /books/:id/read`: superficie nueva sin necesidad |
| `isRead` en el resumen | El botón de la fila necesita el estado sin pedir la ficha | Pedir la ficha por fila: cascada de peticiones |
| `notes` fuera del resumen | Evita enviar texto largo en cada página | Incluirlo: más peso y ningún uso en la fila |
| Notas fuera de `searchText` | Son texto personal y ensuciarían la búsqueda | Buscar en notas: más coincidencias y otro índice |
| Sin índice para `isRead` | Baja cardinalidad y escala personal | Índice compuesto: mantenimiento sin beneficio probado |
| Optimista con rollback | El gesto se siente inmediato y no miente si falla | Esperar al servidor: simple pero con retardo |
| Filtro `read=read|unread` | Enumera estados y encaja con `status` | `isRead=true|false`: coerción de query más frágil |
| Botón solo en el listado | Es donde el usuario pidió el gesto rápido | Duplicarlo en la ficha: dos estados de error |
| Sin migración | `isRead` ausente se lee como `false` | Backfill: escritura masiva innecesaria |

## Seguridad (OWASP)

- **A01**: una única biblioteca; el resumen no devuelve notas y la ficha solo el libro pedido.
- **A02**: no hay secretos nuevos ni se guardan en el cliente.
- **A03**: Zod en la frontera, filtro enumerado y notas tratadas como texto; no se concatenan
  consultas.
- **A04**: límites de notas, body limitado y paginación con máximo.
- **A05**: se mantienen helmet, CORS y Swagger desactivado en producción.
- **A07**: el cambio de lectura usa el rate limit global; no se añade un endpoint público nuevo.
- **A09**: no se registran notas ni cuerpos completos.
- **A10**: sin peticiones externas ni URLs nuevas.
- **XSS**: saneado y renderizado como texto; React escapa.

## Estrategia de tests

- **Shared**: `text.test.ts` para párrafos, HTML, entidades, CRLF, emoji, límites y vacío;
  `books.test.ts` para `notes`/`isRead` en libro, resumen, alta, PATCH y query.
- **API**: `books.service.test.ts` para alta, edición, borrado de notas, solo `isRead`, cambio de
  ISBN que conserva los campos y filtro; `books.routes.test.ts` para 201/200/400; integración para
  documento antiguo y persistencia; `openapi.test.ts` para esquemas y parámetro `read`.
- **Web**: `form-values.test.ts` y `payload.test.ts` para el diff; `book-form.test.tsx` y
  `form-page.test.tsx` para los campos y el PATCH; `read-toggle.test.tsx` para teclado,
  `aria-pressed`, error y rollback; `list-query.test.ts` para URL y filtros activos;
  `list-page.test.tsx` para filtro, anuncio y estados; `detail-page.test.tsx` para notas y lectura;
  `books.api.test.ts` para la query.
- Sin dependencias nuevas. Los tests se ejecutan con `pnpm -r --workspace-concurrency=1 test` en
  esta máquina si `mongodb-memory-server` falla en paralelo.

## Riesgos y pendientes

- **Árbol sucio**: la 006 tiene cambios sin commitear. La implementación de la 007 debe empezar
  cuando el mantenedor haya commitado o con una copia de seguridad explícita.
- **`default(false)` en el PATCH**: si se aplica en `bookUpdateRequestSchema`, cualquier edición
  marcaría el libro como pendiente. El valor por defecto va solo en el alta.
- **Esquemas estrictos**: añadir `isRead` obliga a actualizar todos los fixtures de `Book` y
  `BookSummary` en shared, API y web; si falta uno, la validación falla en tiempo de ejecución.
- **Documentos antiguos**: sin la normalización `?? false` en el repositorio, el contrato estricto
  rechaza la respuesta.
- **Caché optimista**: hay que tipar `setQueriesData<BookListResponse>` y restaurar el snapshot
  exacto; un rollback parcial deja filas incoherentes.
- **Sin índice**: si el catálogo crece mucho, el filtro por `isRead` puede pedir un índice
  compuesto; se decidirá con datos, no por intuición.
- **Guía de aprendizaje**: se escribirá durante la implementación, con el código real; no se
  adelanta ahora para que no documente algo que todavía no existe.
