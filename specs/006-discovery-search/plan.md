# Plan 006 — Búsqueda externa y alta desde resultados

Spec: [spec.md](./spec.md) · Estado: implementada

> Spec aprobada el 01/12/2026 e implementada el 01/12/2026. Plan y tareas cerrados.

> Implementación por tareas. Cada tarea se cierra con tests y `pnpm check` en verde antes de pasar
> a la siguiente.

## Alcance

Cubre RF-1 a RF-51: endpoint de búsqueda externa, proveedores de búsqueda, mezcla y deduplicación,
marcado de duplicados, alta directa con y sin ISBN, pantalla `/discover`, estados, accesibilidad y
responsive.

Orden de trabajo:

1. Contratos compartidos y constantes.
2. Lógica pura de mezcla, deduplicación y paginación.
3. Búsqueda en Open Library y Google Books.
4. `lookup` ISBN y consulta de ISBN existentes.
5. Service de descubrimiento.
6. Ruta, controller, wiring y rate limit.
7. OpenAPI.
8. Cliente web, query y URL.
9. Pantalla de búsqueda.
10. Alta directa, navegación, verificación y documentación.

No incluye: lote, prellenado del formulario, caché de búsquedas por texto, paginación profunda,
nuevos proveedores, cambios en los contratos existentes de libros o ISBN, ni colecciones nuevas.

## Fronteras con otras specs

- **Spec 002**: se amplían los proveedores con `search`; `POST /api/isbn/validate` y su contrato no
  cambian. El modo ISBN reutiliza la caché `isbnLookups` y el single-flight mediante un nuevo método
  interno `lookup`.
- **Spec 003**: el alta directa usa `POST /api/books` tal como está. El servidor revalida y calcula
  la validación. Solo se añade una consulta de lectura para saber qué ISBN ya existen.
- **Spec 004**: se reutilizan shell, tokens, componentes de estado, formulario manual y ficha. No se
  toca el formulario ni se añade prellenado.
- **Spec 005**: el manejo de `invalid_json` no cambia; el nuevo endpoint no tiene cuerpo.
- **Proveedores**: el navegador solo habla con `VITE_API_URL`; las llamadas a Open Library y Google
  Books salen del servidor.

## Contratos y datos

### Endpoint

```
GET /api/discovery/search?q=...&by=title|author|isbn&page=1&limit=10
```

| Caso | Respuesta |
| --- | --- |
| Resultados (incluido vacío) | `200 { data: DiscoveryResult[], meta }` |
| Query inválida | `400 validation_error` con `details.issues` |
| ISBN con formato o checksum inválido | `400 invalid_isbn` |
| Rate limit superado | `429 too_many_requests` |
| Ambas fuentes caídas | `503 providers_unavailable` |

Un resultado vacío es `200`; `404` no se usa en este endpoint.

### Esquemas compartidos

`packages/shared/src/schemas/discovery.ts`:

- `discoveryModeSchema`: `title`, `author`, `isbn`.
- `discoveryProviderSchema`: `open_library`, `google_books`.
- `discoverySearchQuerySchema`: `q` obligatorio y recortado; `by` con valor por defecto `title`;
  `page` y `limit` coercionados, con mínimos y máximos; en modo `isbn` se limita la longitud de la
  entrada al máximo de ISBN.
- `discoveryResultSchema`:

  ```ts
  {
    providers: DiscoveryProvider[]; // 1–2
    title: string;
    authors: string[];
    isbn13?: string;
    publishedYear?: number;
    publisher?: string;
    coverUrl?: string; // solo https
    alreadyInLibrary: boolean;
  }
  ```

- `discoveryMetaSchema`: `page`, `limit`, `total`, `totalPages`, `truncated`, `degraded`.
- `discoverySearchResponseSchema`: `{ data: DiscoveryResult[], meta: DiscoveryMeta }`.

Tipos exportados: `DiscoveryMode`, `DiscoveryProvider`, `DiscoveryResult`, `DiscoverySearchQuery`,
`DiscoveryMeta`, `DiscoverySearchResponse`.

### Constantes compartidas

`packages/shared/src/constants/discovery.ts`:

- `DISCOVERY_SEARCH_MODES = ['title', 'author', 'isbn']`.
- `DISCOVERY_DEFAULT_MODE = 'title'`.
- `DISCOVERY_MAX_QUERY_LENGTH = 100`.
- `DISCOVERY_PAGE_DEFAULT = 10`.
- `DISCOVERY_PAGE_MAX = 40`.
- `DISCOVERY_PROVIDER_POOL = 40` (máximo por fuente y petición; coincide con el máximo de Google
  Books).
- `DISCOVERY_RATE_LIMIT_MAX = 10`.

No se duplican umbrales en el frontend ni en la API.

### Proveedores

Se amplían las factorías existentes con una capacidad de búsqueda, sin cambiar `lookup`:

- `ProviderSearchQuery`: `mode: 'title' | 'author'`, `term`, `limit`.
- `ProviderSearchResult`: `provider`, `records: ProviderRecord[]`, `total`.
- `CatalogSearchProvider`: `name` y `search(query)`.
- Open Library Search: `title=`, `author=`, `limit`, `fields` acotados (`title`, `author_name`,
  `first_publish_year`, `publisher`, `isbn`, `cover_i`).
- Google Books: `intitle:"..."` o `inauthor:"..."`, `maxResults`, `startIndex=0`,
  `printType=books`.
- El texto se codifica y se escapan comillas y barras; el `User-Agent` de Open Library se mantiene.
- Se normaliza el ISBN con `normalizeIsbn`; si no es válido, el resultado se queda sin ISBN.
- Se recortan título, autoría y editorial a los máximos compartidos; se descartan resultados sin
  título y portadas que no sean `https`.
- `total` sale de `num_found` (Open Library) o `totalItems` (Google Books); si falta, se usa el
  número de registros.

### MongoDB

- Sin colecciones, campos ni índices nuevos.
- `books.repository` añade `findExistingIsbns(isbns: string[]): Promise<string[]>` con una consulta
  `$in` que solo proyecta `isbn13`. Devuelve los ISBN existentes y ningún otro dato.
- Se reutilizan los índices actuales. No hay migración.

### Dependencias

Ninguna nueva. Se usan Zod, Express, Mongoose, TanStack Query, Testing Library y Vitest ya
instalados.

## Archivos y responsabilidades

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `packages/shared/src/constants/discovery.ts` (nuevo) | Modos, página, ventana, rate limit. | RF-3, RF-13, RF-15, RF-24 |
| `packages/shared/src/schemas/discovery.ts` (nuevo) | Query, resultado, meta y respuesta. | RF-3, RF-21, RF-24 |
| `packages/shared/src/discovery/merge.ts` (nuevo) | Mezcla por turnos, deduplicación y fusión. | RF-16…RF-20 |
| `packages/shared/src/discovery/pagination.ts` (nuevo) | Página, total, totalPages, trunado y degradado. | RF-24, RF-25 |
| `packages/shared/src/index.ts` | Exportar lo nuevo. | — |
| `apps/api/src/modules/isbn/providers/provider.ts` | Tipos e interfaz de búsqueda. | RF-6, RF-8 |
| `apps/api/src/modules/isbn/providers/open-library.ts` | `search` y mapeo de Open Library. | RF-6, RF-13, RF-21 |
| `apps/api/src/modules/isbn/providers/google-books.ts` | `search` y mapeo de Google Books. | RF-6, RF-13, RF-21 |
| `apps/api/src/modules/isbn/isbn.service.ts` | `lookup(isbn13)` con caché y single-flight. | RF-7 |
| `apps/api/src/modules/discovery/discovery.service.ts` (nuevo) | Modos, consulta paralela, degradación, mezcla y duplicados. | RF-6…RF-26 |
| `apps/api/src/modules/discovery/discovery.controller.ts` (nuevo) | Respuesta `200` y paso de errores. | RF-1…RF-15 |
| `apps/api/src/modules/discovery/discovery.routes.ts` (nuevo) | `GET /search`, validación y rate limit. | RF-3, RF-15 |
| `apps/api/src/modules/books/books.repository.ts` | `findExistingIsbns`. | RF-22 |
| `apps/api/src/app.ts` | Montar `/api/discovery` y su rate limit. | RF-1, RF-15 |
| `apps/api/src/main.ts` | Compartir proveedores y crear el service. | — |
| `apps/api/src/docs/openapi.ts` | Ruta, esquemas, ejemplos y errores. | RF-3, RF-15 |
| `apps/api/src/docs/openapi.test.ts` | Comprobación de la documentación. | — |
| `apps/web/src/features/discovery/discovery.api.ts` (nuevo) | Llamada y validación de respuesta. | RF-1, RF-51 |
| `apps/web/src/features/discovery/use-discovery.ts` (nuevo) | Query con `enabled` y `keepPreviousData`. | RF-2, RF-40 |
| `apps/web/src/features/discovery/use-add-discovery-result.ts` (nuevo) | Alta directa, estados por resultado y caché. | RF-27…RF-36 |
| `apps/web/src/features/discovery/add-payload.ts` (nuevo) | Resultado → `BookCreateRequest`, con o sin motivo. | RF-27, RF-28 |
| `apps/web/src/features/discovery/discovery-query.ts` (nuevo) | Parseo y serialización de `q`, `by` y `page`. | RF-40, RF-41 |
| `apps/web/src/features/discovery/discovery-page.tsx` + `.module.css` (nuevos) | Pantalla, formulario, estados, lista y paginación. | RF-39…RF-50 |
| `apps/web/src/features/discovery/discovery-result-row.tsx` (nuevo) | Resultado, badges, acción y motivo sin ISBN. | RF-44…RF-47 |
| `apps/web/src/lib/query-keys.ts` | Claves de descubrimiento. | RF-40 |
| `apps/web/src/lib/labels.ts` | Etiquetas para una lista de proveedores. | RF-44 |
| `apps/web/src/router.tsx` | Ruta `/discover`. | RF-39 |
| `apps/web/src/features/books/list/list-page.tsx` + CSS | Acción “Buscar en fuentes”. | RF-39 |
| Tests junto al código | Unitarios, providers, service, ruta, componentes y página. | Todos |

## Lógica pura

Sin React, sin red y con tests unitarios:

- `mergeDiscoveryResults(openLibrary, googleBooks): DiscoveryResult[]`: intercala por turnos,
  deduplica por ISBN o por título+autoría normalizados, fusiona campos ausentes y acumula
  `providers`. Respeta el orden de relevancia de cada fuente.
- `titleAuthorsKey(record): string`: `normalizeText(title)` + autorías normalizadas y ordenadas.
- `markAlreadyInLibrary(results, isbns): DiscoveryResult[]`: clona y pone el booleano; no muta.
- `buildDiscoveryMeta(total, page, limit, flags): DiscoveryMeta`: reutiliza `buildPaginationMeta` y
  añade `truncated`/`degraded`.
- `buildDiscoveryPage(results, page, limit, flags)`: corrige la página fuera de rango y devuelve
  `data` y `meta`.
- `parseDiscoverySearchParams(searchParams): DiscoverySearchState`: descarta parámetros inválidos,
  aplica defaults y limita longitudes.
- `toDiscoverySearchParams(state): URLSearchParams`: serializa solo lo distinto del valor por
  defecto.
- `toDiscoveryQuery(state): DiscoverySearchQuery | null`: `null` si no hay texto; limita el texto y
  fija `limit`.
- `toAddPayload(result, reason?): BookCreateRequest`: incluye `isbn` si existe; si no, exige motivo
  y envía `noIsbnReason`; nunca envía campos de validación.
- `resultKey(result): string`: ISBN o título+autoría para el estado local y las claves de React.
- `providerLabels(providers): string`: une las etiquetas de proveedor con un separador estable.

## Algoritmo (pseudocódigo)

### Búsqueda por título o autoría

```
query = validar(q, by, page, limit)
[ol, gb] = Promise.allSettled([
  openLibrary.search({ mode: by, term: q, limit: 40 }),
  googleBooks.search({ mode: by, term: q, limit: 40 }),
])
si ambos rechazados por ProviderError: 503 providers_unavailable
si alguno rechazado por error inesperado: propagar
degraded = alguno rechazado
recordsOl = ol.fulfilled ? ol.records : []
recordsGb = gb.fulfilled ? gb.records : []
truncated = (ol.total > 40) || (gb.total > 40)
merged = mergeDiscoveryResults(recordsOl, recordsGb)
page = buildDiscoveryPage(merged, query.page, query.limit, { truncated, degraded })
isbns = page.data.map(r => r.isbn13).filter(Boolean)
existentes = await library.findExistingIsbns(isbns)
data = markAlreadyInLibrary(page.data, new Set(existentes))
devolver { data, meta: page.meta }
```

### Búsqueda por ISBN

```
normalized = normalizeIsbn(q)
si !normalized: 400 invalid_isbn
result = await isbnService.lookup(normalized.isbn13)
si result.status == 'providers_unavailable': 503
records = result.records
merged = mergeDiscoveryResults(records de OL, records de GB)
merged = exactoPrimero(merged, normalized.isbn13)
page = buildDiscoveryPage(merged, query.page, query.limit, { truncated: false, degraded: false })
marcar alreadyInLibrary igual que arriba
```

### Alta directa

```
al pulsar Añadir:
  si result.isbn13:
    payload = { title, authors, isbn: result.isbn13, publishedYear?, publisher?, coverUrl? }
  si no:
    abrir selector de motivo
    payload = { title, authors, publishedYear?, publisher?, coverUrl?, noIsbnReason }
  POST /api/books
  201: marcar resultado como añadido, mostrar validation.status y enlace a ficha
  409 isbn_exists: marcar como ya presente, sin duplicar
  400 invalid_isbn / validation_error: mostrar error y conservar resultado
  429/503/red: mostrar error con Reintentar
  mientras hay una alta: deshabilitar las acciones de alta
```

### Interfaz

```
/discover:
  si no hay q: estado inicial explicativo
  useDiscoverySearch(query) con keepPreviousData
  carga: esqueletos; error: ErrorState con Reintentar
  total 0: EmptyState de sin resultados
  total > 0: contador, filas, paginación
  si truncated: aviso “Hay más resultados en las fuentes; afina la búsqueda”
  si degraded: aviso “Una fuente no respondió; los resultados pueden estar incompletos”
  cambiar q/by: página 1 y push a la URL
  cambiar página: push a la URL
  parámetros inválidos: replace con los normalizados
  página fuera de rango: replace a la última
```

## Interfaz

### Entrada y shell

- Acción secundaria “Buscar en fuentes” en `headerActions` del listado, junto a “Añadir libro” y
  “Buscar en el catálogo”. En móvil las acciones se apilan sin scroll horizontal.
- Ruta `/discover` dentro del shell existente; la barra superior no cambia.
- Título del documento: “Buscar libros”.

### Pantalla

- Cabecera con título `--text-h1`, subtítulo de una línea y sin halo (el halo es solo del home).
- Formulario: selector “Buscar por” (Título, Autoría, ISBN), campo con label visible, botón primario
  “Buscar”. Enter envía; nunca se consulta por pulsación.
- Resultados en filas de 56–64 px: portada 40×60 o sustituto, título, autoría, año y editorial, ISBN
  en Geist Mono, badges de proveedor, badge “Ya en tu biblioteca” y acción.
- Alta con ISBN: botón secundario “Añadir”. Alta sin ISBN: botón “Añadir sin ISBN” que despliega un
  `fieldset` con los tres motivos y “Añadir sin ISBN / Cancelar”.
- Estado de la fila: “Añadiendo…”, “Añadido” con enlace “Ver ficha”, error con “Reintentar”.
- Aviso de la pantalla: “Se guarda con los datos de la fuente; el servidor vuelve a comprobar el
  ISBN.”
- Paginación anterior/siguiente, contador “1–10 de 37” y avisos de truncado/degradado.
- Estados: inicial, carga con esqueletos, vacío, sin resultados, error, `429` y `503`.
- Responsive 375/1280; filas apiladas en móvil; acciones de 40×40; foco visible; `aria-live` para
  contador, página y altas.
- Solo tokens de `tokens.css`; sin hex, sombras, degradados ni colores de acento.

### Copy principal

| Elemento | Texto |
| --- | --- |
| Título | Buscar libros |
| Subtítulo | Busca en Open Library y Google Books y añade lo que te interese. |
| Modos | Título · Autoría · ISBN |
| Botón | Buscar |
| Inicial | Busca por título, autoría o ISBN para empezar. |
| Sin resultados | No hay resultados · Prueba con otro título, otra autoría u otro ISBN. |
| Error | No se pudo completar la búsqueda. |
| Truncado | Hay más resultados en las fuentes; afina la búsqueda. |
| Degradado | Una fuente no respondió; los resultados pueden estar incompletos. |
| Duplicado | Ya en tu biblioteca |
| Alta | Añadir · Añadir sin ISBN · Añadiendo… · Añadido · Ver ficha |
| Motivos | Autoeditado · Antiguo · Desconocido |
| Aviso | Se guarda con los datos de la fuente; el servidor vuelve a comprobar el ISBN. |

## Decisiones y alternativas descartadas

| Decisión | Por qué | Alternativa descartada |
| --- | --- | --- |
| Endpoint de solo lectura `GET /api/discovery/search` | Búsqueda idempotente y cacheable por el cliente | `POST`: no hay cuerpo que justifique escribirlo |
| Mezclar ambas fuentes en título/autoría | Cobertura y decisión del mantenedor | Una sola fuente o cadena de respaldo |
| Ventana de 40 por fuente | Máximo de Google Books y coste acotado | Paginación profunda en cada fuente: más llamadas y resultados inestables |
| Deduplicar por ISBN o título+autoría | Evita repetidos entre fuentes | Solo por título: fusionaría ediciones distintas |
| `providers` como lista | Un libro puede estar en ambas fuentes | `provider` singular: pierde información |
| Sin caché de texto | Decisión del mantenedor y volumen bajo | Nueva colección con TTL: más infraestructura |
| Alta directa con `POST /api/books` | Reutiliza validación, unicidad y errores existentes | Endpoint de importación: duplica reglas |
| Motivo obligatorio sin ISBN | Coherente con la spec 002 y sin deducir datos | Motivo por defecto: inventa información |
| Sin formulario intermedio | Alta rápida, decisión del mantenedor | Prellenado del formulario: más pasos |
| Mostrar estado tras el alta | Compensa la falta de revisión previa | Guardar en silencio: el usuario no sabría qué se guardó |
| Duplicados solo por ISBN | Evita falsos positivos con títulos iguales | Comparar título+autoría: impreciso |
| `truncated` y `degraded` en meta | Honestidad sobre límites y caídas | Ocultar la limitación o devolver lista vacía |
| Rate limit específico | Protege la cuota de las fuentes | Compartir solo el global: menos control |

## Seguridad (OWASP)

- **A01**: no hay autorización por diseño (biblioteca única); el endpoint no expone datos de otros
  libros, solo `alreadyInLibrary` como booleano.
- **A02**: sin secretos nuevos; la clave de Google Books sigue solo en el servidor y nunca se envía
  al navegador ni a logs.
- **A03**: query validada con Zod; el texto se codifica y se escapa antes de construir la URL; las
  URLs de proveedor son fijas y no se aceptan URLs del usuario.
- **A04**: longitud de consulta, página máxima, ventana de 40 por fuente, timeout de proveedor y sin
  reintentos automáticos.
- **A05/A07**: se mantienen helmet, CORS restringido, Swagger desactivado en producción y rate limit
  específico de 10/min.
- **A09**: logs con modo, fuente, número de resultados, latencia y degradación; nunca la consulta
  completa, el JSON crudo ni datos personales.
- **A10/SSRF**: solo hosts fijos de Open Library y Google Books con `https`; las portadas solo se
  aceptan con `https` y se usan como `img`.
- **XSS**: los datos de las fuentes se pintan como texto; React los escapa; nada de
  `dangerouslySetInnerHTML`.
- **Alta directa**: el estado de validación nunca se acepta del resultado; lo calcula el servidor.
  Un ISBN con checksum inválido no se guarda.
- **Dependencias**: se usa el stack aprobado; la deuda de `pnpm audit` es previa y se anota.

## Estrategia de tests

- **Shared (Vitest)**: esquemas y defaults; mezcla por turnos; deduplicación por ISBN y por
  título+autoría; fusión de campos y `providers`; página fuera de rango; meta con
  `truncated`/`degraded`.
- **API providers**: fixtures de Open Library Search y Google Books; URL construida con comillas y
  acentos; ISBN-10/ISBN-13; ISBN inválido; portada `http`; resultado sin título; cero resultados;
  `totalItems`/`num_found`; timeout y respuesta ilegible; sin red real.
- **API service**: consulta paralela; una fuente caída; ambas caídas; error inesperado; mezcla;
  duplicados; `truncated`/`degraded`; modo ISBN con `lookup`; `alreadyInLibrary`.
- **API routes (Supertest)**: `200` con resultados y vacío; `400` de query e ISBN; `429`; `503`;
  rate limit; el navegador no sale a proveedores.
- **OpenAPI**: ruta, parámetros, respuestas y ejemplos con `providers`, `alreadyInLibrary`,
  `truncated` y `degraded`.
- **Web**: validación de respuesta; parser/serializador de URL; `toAddPayload`; página con estados
  inicial/carga/vacío/error/resultados/paginación; alta con ISBN, `409`, `503`, `429`; alta sin ISBN
  con motivo; duplicados; responsive y accesibilidad.
- **Sin red real**: se mockea `fetch` o los módulos de API; sin MSW ni dependencias nuevas.
- **Verificación final**: `pnpm test`, `pnpm check`, `pnpm build`, Chrome DevTools y MongoDB MCP.

## Riesgos y pendientes

- **Mezcla de fuentes**: el orden por turnos es simple y predecible, pero no es una relevancia
  semántica; se acepta para esta iteración. Alternativa futura: puntuación por similitud de consulta.
- **Duplicados sin ISBN**: no se detectan por título; es una limitación conocida y visible.
- **Open Library devuelve obras**: el ISBN elegido puede ser de otra edición; el servidor revalida y
  puede devolver `mismatch`, que el usuario ve tras el alta.
- **Sin caché**: cada página vuelve a consultar ambas fuentes; el rate limit y la ventana acotan el
  coste. Si molesta, se puede añadir caché en memoria o Mongo en otra spec.
- **Alta directa sin revisión**: el usuario puede guardar datos imperfectos; se mitiga mostrando el
  estado resultante y el enlace a la ficha.
- **Cuota de Google Books**: sin clave puede limitar; la clave es opcional y ya está soportada.
- **Auditoría**: la deuda de `zod`/`vitest` es previa; no se corrige en esta spec.
- **Depende del mantenedor**: aprobar este plan y las tareas antes de implementar; cualquier cambio
  de alcance vuelve a la spec.
