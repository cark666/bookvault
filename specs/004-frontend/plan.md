# Plan 004 — Interfaz de la biblioteca

Spec: [spec.md](./spec.md) · Estado: aprobada el 01/12/2026

> Implementación en curso por tareas. Cada tarea se cierra con tests y `pnpm check` en verde antes
> de pasar a la siguiente.

## Alcance

Cubre RF-1 a RF-59: paquete web, tokens y estilos globales, shell y navegación, listado con
búsqueda/filtro/orden/paginación, ficha, formulario de alta y edición, comprobación de ISBN,
avisos de validación, borrado con confirmación en línea, estados de carga/vacío/sin
resultados/error, accesibilidad y responsive.

Orden de trabajo:

1. Paquete `apps/web`, dependencias aprobadas, configuración de Vite y Vitest, tokens y estilos
   globales.
2. Cliente HTTP, errores, etiquetas, formato, shell y rutas.
3. Listado de solo lectura con sus estados.
4. Búsqueda, filtros, orden, URL y borrado desde el listado.
5. Ficha completa con bloque de validación y borrado.
6. Formulario: modelo, resolución con esquemas compartidos, campos y edición.
7. Comprobación de ISBN: estados, candidatos y resolución de diferencias.
8. Guardado: alta, PATCH con diferencias, errores y caché de consultas.
9. Guardia de cambios sin guardar, accesibilidad y responsive.
10. Verificación completa y documentación.

No incluye cambios en `packages/shared`, API, OpenAPI ni Mongo. Tampoco incluye Playwright,
despliegue, autenticación ni modo oscuro.

## Fronteras con otras specs

- **Spec 003**: se consume el contrato de `/api/books` tal como está. No se añaden campos, rutas ni
  códigos de error.
- **Spec 002**: se consume `POST /api/isbn/validate` solo desde la acción explícita "Comprobar
  ISBN". El guardado vuelve a validar en el servidor a través de `/api/books`.
- **Proveedores ISBN**: el navegador nunca llama a Open Library ni a Google Books. La única salida
  de red es `VITE_API_URL`.
- **Spec de despliegue/e2e**: Playwright y la verificación automatizada del flujo completo quedan
  fuera; esta spec usa Testing Library y Chrome DevTools.

## Contratos y datos

### Endpoints consumidos

| Operación | Éxito | Errores que trata la interfaz |
| --- | --- | --- |
| `GET /api/books` | `200 { data: BookSummary[], meta }` | `400`, `429` |
| `GET /api/books/{id}` | `200 { data: Book }` | `400`, `404`, `429` |
| `POST /api/books` | `201 { data: Book }` | `400` (`validation_error`, `invalid_isbn`), `409` (`isbn_exists`), `429`, `503` |
| `PATCH /api/books/{id}` | `200 { data: Book }` | `400`, `404`, `409`, `429`, `503` |
| `DELETE /api/books/{id}` | `204` | `400`, `404`, `429` |
| `POST /api/isbn/validate` | `200` con la unión `verified`/`mismatch`/`not_found`/`no_isbn` | `400` (`invalid_isbn`, `validation_error`), `429`, `503` |

- Cuerpo de error: `{ error: { code, message, details? } }`. `details.issues` es una lista de
  `{ path, message }` para los errores de validación.
- Todas las respuestas de éxito se validan en tiempo de ejecución con los esquemas compartidos.
  Una respuesta que no cumpla el contrato se trata como `invalid_response` y muestra un error
  genérico.
- No se modifican `packages/shared`, OpenAPI, MongoDB ni la API.

### Tipos y esquemas reutilizados

- `Book`, `BookSummary`, `BookListQuery`, `BookListResponse`, `BookCreateRequest`,
  `BookUpdateRequest` e `IsbnValidateResponse`.
- `bookListQuerySchema`, `bookCreateRequestSchema`, `bookUpdateRequestSchema`,
  `bookResponseEnvelopeSchema`, `bookListResponseSchema`, `bookIdParamSchema`,
  `isbnValidateRequestSchema`, `isbnValidateResponseSchema`.
- Constantes: `BOOK_PAGE_DEFAULT`, `BOOK_PAGE_MAX`, `BOOK_MAX_TITLE_LENGTH`,
  `BOOK_MAX_AUTHORS`, `BOOK_MAX_AUTHOR_LENGTH`, `BOOK_MAX_PUBLISHER_LENGTH`,
  `BOOK_MAX_SYNOPSIS_LENGTH`, `BOOK_MAX_SEARCH_LENGTH`, `BOOK_SORT_VALUES`,
  `BOOK_DEFAULT_SORT`, `SAVED_VALIDATION_STATUSES`, `NO_ISBN_REASONS`, `BOOK_ID_PATTERN`.
- No se duplican umbrales, estados, pesos ni textos de validación.

### Dependencias (aprobadas el 30/11/2026)

Runtime:

- `react`, `react-dom` 19.
- `react-router` 7; `RouterProvider` se importa de `react-router/dom`.
- `@tanstack/react-query` 5.
- `react-hook-form` 7 y `@hookform/resolvers` (adaptador de Zod), en una versión compatible con la
  versión 3 de Zod que usa `@bookvault/shared`.
- `zod` con la misma versión que `@bookvault/shared`, para el resolver y los esquemas locales de
  error y entorno.
- `lucide-react` para los iconos.
- `@fontsource-variable/geist` y `@fontsource-variable/geist-mono` para tipografía self-hosted.

Desarrollo:

- `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `@types/node`.
- `vitest` 3 (misma versión que API y shared), `jsdom`, `@testing-library/react`,
  `@testing-library/jest-dom`, `@testing-library/user-event`.

No se añade ninguna otra librería: ni MSW, ni utilidades de estado global, ni frameworks CSS.
`eslint.config.js` se amplía con los globales de navegador para `apps/web/**`; no se añaden plugins.

### Entorno y fuentes

- `VITE_API_URL` es la única variable del frontend; valor por defecto `http://localhost:4000`.
- Se versiona `apps/web/.env.example` con esa variable, sin secretos.
- Las fuentes se sirven desde el paquete, no desde un CDN.
- `@bookvault/shared` se consume compilado. Los scripts de web compilan shared antes de `dev`,
  `test`, `typecheck` y `build` para que un clon limpio funcione.

## Archivos y responsabilidades

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `apps/web/package.json` | paquete `@bookvault/web`, scripts y dependencias aprobadas | — |
| `apps/web/tsconfig.json`, `tsconfig.node.json` | TypeScript estricto con `moduleResolution: bundler`, DOM y tipos de Vite | — |
| `apps/web/vite.config.ts` | React, CSS Modules, base de desarrollo y proxy/URL de API | — |
| `apps/web/vitest.setup.ts` | `jest-dom`, `matchMedia`, `ResizeObserver` y limpieza entre tests | — |
| `apps/web/index.html` | punto de montaje, idioma `es`, título base | RF-7 |
| `src/main.tsx` | fuentes, estilos globales, `StrictMode` y montaje | RF-53 |
| `src/app.tsx` | `QueryClientProvider` y `RouterProvider`; sin estado global propio | RF-3, RF-9 |
| `src/router.tsx` | rutas `/`, `/books/new`, `/books/:id`, `/books/:id/edit` y `*` | RF-3, RF-4, RF-5 |
| `src/styles/tokens.css` | valores de `DESIGN.md`: color, tipografía, espaciado, radios, movimiento | RF-53 |
| `src/styles/global.css` | reset, foco visible, tipografía base, `prefers-reduced-motion` | RF-53, RF-55, RF-56 |
| `src/lib/http.ts` | única salida HTTP, timeout, abort, JSON y sobre de error | RF-51, RF-59 |
| `src/lib/api-error.ts` | `ApiError`, esquema del error, mapeo de códigos y de `issues` | RF-40, RF-41, RF-51 |
| `src/lib/query-keys.ts` | claves de listado y ficha, sin literales dispersos | RF-9, RF-42 |
| `src/lib/format.ts` | fechas, autoría, ISBN, puntuación y contadores | RF-23, RF-36 |
| `src/lib/labels.ts` | etiquetas de estado, motivo, campo de diferencia y proveedor | RF-24, RF-45 |
| `src/lib/use-document-title.ts` | título del documento por pantalla | RF-7 |
| `src/lib/use-unsaved-changes.ts` | bloqueo de navegación interna y `beforeunload` | RF-49 |
| `src/components/layout/app-shell.tsx` + `.module.css` | barra superior, contenedor, `ScrollRestoration` y foco de ruta | RF-1, RF-2, RF-6, RF-8 |
| `src/components/ui/button.tsx` | variantes primaria, secundaria y ghost; estados de carga y deshabilitado | RF-53, RF-55 |
| `src/components/ui/field.tsx` | label visible, ayuda, error con icono y `aria-describedby` | RF-31, RF-55 |
| `src/components/ui/input.tsx`, `select.tsx`, `textarea.tsx` | controles con tokens y foco visible | RF-31, RF-53 |
| `src/components/ui/badge.tsx` | badge de estado por icono y texto | RF-54 |
| `src/components/ui/cover.tsx` | portada `40×60`/`160×240` y sustituto con el título | RF-10, RF-23, RF-57 |
| `src/components/ui/skeleton.tsx` | bloques planos con la medida del contenido | RF-19, RF-29 |
| `src/components/ui/empty-state.tsx`, `error-state.tsx` | vacío, sin resultados y error con acción | RF-20, RF-21 |
| `src/components/ui/status-message.tsx` | aviso en línea con `role="status"` | RF-52 |
| `src/components/ui/confirm-inline.tsx` | confirmación en línea con foco y Escape | RF-22, RF-27 |
| `src/features/books/books.api.ts` | funciones tipadas de los seis endpoints y validación de respuestas | RF-51, RF-59 |
| `src/features/books/use-books.ts` | consultas, mutaciones e invalidación de listado/ficha | RF-9, RF-22, RF-39, RF-43 |
| `src/features/books/use-isbn-check.ts` | mutación de comprobación y foto de los datos comprobados | RF-33…RF-38 |
| `src/features/books/list/list-page.tsx` + `.module.css` | cabecera, halo, contador, estados y composición del listado | RF-9…RF-22 |
| `src/features/books/list/book-row.tsx` | fila, portada, título, autoría, ISBN, badge y acciones | RF-10, RF-11 |
| `src/features/books/list/list-controls.tsx` | buscador, filtro, orden y limpieza | RF-12, RF-14, RF-15 |
| `src/features/books/list/pagination.tsx` | anterior/siguiente y contador | RF-16 |
| `src/features/books/list/delete-book-action.tsx` | borrado con confirmación en línea y resultado anunciado | RF-22 |
| `src/features/books/detail/detail-page.tsx` + `.module.css` | ficha, portada, metadatos, sinopsis, validación y acciones | RF-23…RF-29 |
| `src/features/books/detail/validation-summary.tsx` | badge, fecha, diferencias y motivo de ausencia | RF-24, RF-25 |
| `src/features/books/detail/differences-list.tsx` | pares etiqueta/valor responsive | RF-25, RF-57 |
| `src/features/books/form/form-page.tsx` + `.module.css` | alta/edición, carga inicial, guardia y navegación final | RF-30, RF-39, RF-43…RF-50 |
| `src/features/books/form/book-form.tsx` | campos, grupos, errores, envío y avisos | RF-30…RF-50 |
| `src/features/books/form/authors-field.tsx` | lista de autoría con alta y baja | RF-30, RF-31 |
| `src/features/books/form/no-isbn-field.tsx` | interruptor y motivos | RF-45, RF-46 |
| `src/features/books/form/isbn-check-panel.tsx` | botón, estados, diferencias, candidatos y `aria-live` | RF-33…RF-38 |
| `src/features/books/form/candidates-list.tsx` | hasta cinco candidatos con puntuación y elección | RF-36 |
| `src/features/books/form/form-values.ts` | valores por defecto, modelo del formulario, sincronización del interruptor y mapeo de issues | RF-31, RF-45…RF-48 |
| `src/features/books/form/payload.ts` | alta y PATCH con solo campos modificados | RF-39, RF-43, RF-44 |
| `src/features/books/form/registry-merge.ts` | aplicar registro en `mismatch`; completar vacíos en `verified` | RF-34, RF-35 |
| `src/features/books/form/candidate-merge.ts` | completar solo campos vacíos desde un candidato | RF-36 |
| `src/pages/not-found-page.tsx` | ruta desconocida | RF-5 |
| Tests junto al código | unitarios, componentes y páginas con Testing Library | Todos |

## Lógica pura

Funciones sin React, sin red y con tests unitarios:

- `parseListSearchParams(searchParams): BookListQuery`: descarta `limit`, valida página, búsqueda,
  estado y orden con las constantes compartidas y cae al valor por defecto campo a campo.
- `toListSearchParams(query): URLSearchParams`: serializa solo lo distinto del valor por defecto.
- `normalizePageAfterResponse(meta, currentPage): number`: si la página pedida supera
  `totalPages`, devuelve la última; con total 0 devuelve 1.
- `pageAfterDelete(meta, currentPage, deletedInPage): number`: retrocede si se borra el único
  elemento de una página que no es la primera.
- `hasActiveFilters(query): boolean`: decide entre vacío de catálogo y sin resultados.
- `BookFormValues = z.input<typeof bookCreateRequestSchema>`: valores de entrada del formulario,
  con cadenas vacías permitidas en los inputs; el resolver los transforma al tipo de salida.
- `formValuesFromBook(book)` y `emptyFormValues()`: valores iniciales del formulario, con cadenas
  vacías en los inputs de texto y el interruptor `noIsbn` calculado desde el ISBN.
- `toUpdateRequest(initialBook, values): BookUpdateRequest | null`: compara campo a campo, envía
  `null` al vaciar opcionales, omite lo no modificado, gestiona las transiciones de ISBN y devuelve
  `null` si no hay cambios. Si cambia el motivo de ausencia, envía `isbn: null` junto al motivo,
  porque el esquema compartido no admite `noIsbnReason` sin esa marca.
- `mapContractIssues(issues, noIsbn)`: traduce las rutas de Zod (`authors.0`, `noIsbnReason`) a
  campos del formulario; con el interruptor apagado, el error de motivo se presenta como
  "indica un ISBN o marca que no tiene ISBN".
- `applyRegistryDifferences(values, validation): BookFormValues`: en `mismatch`, aplica título,
  autoría y sinopsis del registro, y año/editorial a partir de las diferencias; en `verified`,
  completa solo vacíos. La portada no viaja en la respuesta de validación y no se toca.
- `applyCandidate(values, candidate): BookFormValues`: completa solo campos vacíos y nunca cambia
  el ISBN.
- `isCheckStale(snapshot, values): boolean`: detecta si la comprobación ya no corresponde a los
  datos actuales.
- `hasUnsavedChanges(isDirty, noIsbn, initialNoIsbn): boolean`: incluye el interruptor, que vive
  fuera de react-hook-form.
- `isbnCheckPayload(values): IsbnValidateRequest | null`: exige título e ISBN antes de comprobar.
- `isValidBookId(id): boolean` con `BOOK_ID_PATTERN`, para no pedir ids imposibles.
- `formatCheckedAt(iso)`, `formatDate(iso)`, `formatAuthors(authors)`, `formatScore(score)` y
  `formatCount(range, total)`; locales y zona horaria como parámetros para tests deterministas.
- `statusLabel`, `statusIcon`, `reasonLabel`, `differenceFieldLabel` y `providerLabel`.
- `messageForApiError(error)` y `fieldIssuesFrom(details)`: textos en español, sin códigos internos.

## Algoritmo (pseudocódigo)

### Arranque

```
QueryClient con staleTime 30 s y reintento solo para GET ante red/5xx (máximo 1)
router = createBrowserRouter([
  shell AppShell con ScrollRestoration y foco de ruta:
    '/'            → ListPage
    '/books/new'   → FormPage (alta)
    '/books/:id'   → DetailPage
    '/books/:id/edit' → FormPage (edición)
    '*'            → NotFoundPage
])
RouterProvider desde react-router/dom
```

### Listado

```
query = parseListSearchParams(URL)
si la URL tenía valores inválidos: replace con los valores normalizados
resultado = useQuery(['books','list',query], listBooks(query), keepPreviousData)
si id inválido en la ruta: no aplica (es una ruta distinta)
mientras carga sin datos: esqueletos
si error: ErrorState con Reintentar
si total == 0 y sin filtros: EmptyState con Añadir el primer libro
si total == 0 con filtros: EmptyState de sin resultados con Limpiar búsqueda
si página > totalPages y totalPages > 0: replace a la última página
render cabecera + controles + contador + filas + paginación
al enviar búsqueda o cambiar estado/orden: nueva query, página 1, push a la URL
al borrar: confirmación en línea → DELETE
  éxito: invalidar listado, quitar ficha de la caché, anunciar y ajustar página si hace falta
  404: tratar como ya eliminado, anunciar y refrescar
al pulsar una fila: navegar a /books/:id (las acciones detienen la propagación)
```

### Ficha

```
si !isValidBookId(id): NotFound sin petición
resultado = useQuery(['books','detail',id], getBook(id))
carga: esqueletos; error 404: NotFound; otro: ErrorState con Reintentar
render portada, título, autoría, ISBN, año, editorial, sinopsis, validación, fechas y acciones
validación:
  verified: badge + fecha + diferencias si existen + mensaje de coincidencia
  mismatch: badge + fecha + diferencias
  not_found: badge + fecha + aviso de que se puede conservar
  no_isbn: badge + motivo declarado
eliminar: confirmación en línea → DELETE → navegar al listado con aviso
  404 → navegar al listado como ya eliminado
editar: navegar a /books/:id/edit
```

### Formulario de alta

```
valores iniciales vacíos; noIsbn = false en estado de componente
useForm con zodResolver(bookCreateRequestSchema); el interruptor noIsbn no forma parte de los
valores para no romper el esquema .strict()
Comprobar ISBN:
  si noIsbn: no se muestra
  si falta ISBN o título: error de campo y no se llama
  payload = { isbn, title, authors, publishedYear?, publisher? }
  POST /api/isbn/validate
  200: guardar snapshot y mostrar verified/mismatch/not_found
  400 invalid_isbn: marcar ISBN y bloquear guardado hasta corregir
  429/503/red: aviso no disponible con Reintentar, sin inventar estado
  verified: Completar con el registro (solo vacíos)
  mismatch: Usar datos del registro | Mantener los míos
  not_found: hasta 5 candidatos; elegir completa solo vacíos
  cualquier cambio en ISBN/título/autoría/año/editorial: resultado marcado como obsoleto; si
  cambia el ISBN se limpia también el bloqueo por invalid_isbn
Guardar:
  zodResolver(bookCreateRequestSchema) valida y devuelve el cuerpo ya transformado
  si el último chequeo del ISBN actual fue invalid_isbn: bloquear
  POST /api/books
  201: setQueryData de la ficha, invalidar listado, reset del formulario, navegar a la ficha
  400 validation_error: mapear issues a campos y enfocar el primero
  400 invalid_isbn: error en ISBN
  409 isbn_exists: error en ISBN, conservar todo
  429/503/red: banner con reintento, conservar todo
```

### Formulario de edición

```
cargar ficha; si 404: NotFound
valores = formValuesFromBook(book); noIsbn = !book.isbn13
si cambia el ISBN: aviso de descarte del registro anterior y revalidación al guardar
si se quita el ISBN: exigir motivo y avisar del descarte
Guardar:
  zodResolver(bookCreateRequestSchema) valida los valores actuales
  diff = toUpdateRequest(book, valores)
  si diff == null: aviso "No hay cambios que guardar", sin petición
  validar diff con bookUpdateRequestSchema
  PATCH /api/books/:id
  200: setQueryData de la ficha, invalidar listado, reset, navegar a la ficha
  400/404/409/429/503/red: mismo tratamiento que el alta
Salir:
  si el formulario está sucio: useBlocker muestra confirmación en línea
    Salir sin guardar → blocker.proceed(); Seguir editando → blocker.reset()
  beforeunload para recarga o cierre de pestaña
  tras guardar: reset antes de navegar para no bloquear la salida
```

### Errores

```
ApiError { code, status, issues? }
400 validation_error → issues a campos; si no hay campo, banner
400 invalid_isbn → campo ISBN
404 book_not_found → estado no encontrado
409 isbn_exists → campo ISBN
429 → "Demasiadas peticiones..."
503 → "No se pudo comprobar el ISBN..."
red/timeout → "No se pudo conectar con el servidor."
respuesta fuera de contrato → invalid_response genérico
nunca se muestra el mensaje crudo del servidor ni una traza
```

## Interfaz

### Tokens y estilos

- `tokens.css` reproduce los valores de `DESIGN.md`: `--bg`, `--surface`, `--surface-hover`,
  `--surface-active`, `--text`, `--text-muted`, `--text-subtle`, `--border`, `--border-strong`,
  `--focus-ring`, `--skeleton`, `--halo`, escala tipográfica (`--text-display` a `--text-badge`),
  espaciado `--space-1`…`--space-10`, contenedor `1120px`, radios `8/14/pill`, `--ease` y
  duraciones `150/200ms`.
- `global.css`: `box-sizing`, reset de márgenes, fondo y texto, fuentes Geist, foco visible de
  2 px con offset 2 px, `prefers-reduced-motion` y `font-variant-numeric` para cifras.
- Ningún componente escribe hex, tamaños de fuente ni espaciados fuera de tokens. Sin sombras,
  degradados fuera del halo, `!important`, Tailwind ni estilos en línea.

### Shell

- Barra sticky de 64 px con marca "BookVault" (500, 15 px) que enlaza a `/`, enlace "Biblioteca"
  activo y botón primario "Añadir libro".
- En móvil se mantienen marca y botón; el enlace desaparece.
- Contenedor de 1120 px con padding lateral de 24 px (16 px por debajo de 768 px).
- `ScrollRestoration` y foco al `h1` de cada pantalla; el formulario de edición enfoca el título.

### Listado

- Cabecera con `padding-top` de 96 px (64 px en móvil), título display "Tu biblioteca",
  subtítulo de una línea a 68 ch y halo radial detrás del título, solo aquí.
- Acciones: primaria "Añadir libro" y secundaria "Buscar en el catálogo" que enfoca el buscador.
- Buscador con label visible, botón "Buscar", filtro de estado, orden y "Limpiar filtros".
- Contador "1–20 de 43" con cifras tabulares.
- Filas de 56–64 px: portada 40×60 o sustituto, título en una línea con elipsis, autoría en
  `--text-small`, ISBN en Geist Mono, badge y acciones ghost con `aria-label`.
- Sin resultados y catálogo vacío son estados distintos.
- Paginación anterior/siguiente con botones deshabilitados y anuncio del cambio.
- En móvil la fila se apila: portada, texto, badge y acciones; sin scroll horizontal.

### Ficha

- Portada 160×240 (120×180 en móvil) a la izquierda y bloque de texto con `gap` de 32 px.
- Título `--text-h1`, autoría en `--text-muted`, ISBN en Geist Mono, año y editorial en metadatos.
- Sinopsis como párrafos de texto plano, ancho máximo 68 ch.
- Bloque de validación en tarjeta `--surface`, radio 14 px, borde 1 px: badge, fecha, mensaje de
  estado, diferencias en filas de 40–48 px y motivo si no hay ISBN.
- Acciones al final, separadas por borde superior: secundaria "Editar" y ghost "Eliminar" con
  confirmación en línea.
- Carga con esqueletos de portada y texto; error con "Reintentar"; 404 con enlace al listado.

### Formulario

- Columna única de 560 px; grupos separados 40 px y campos 24 px.
- Orden: ISBN y comprobación; título; autoría; año y editorial; portada; sinopsis; sin ISBN;
  acciones.
- ISBN como protagonista: campo, ayuda de "comprobación de mejor esfuerzo", botón "Comprobar ISBN"
  y panel de resultado con `aria-live`.
- Título obligatorio, autoría como lista (0–20, cada una de 200), año 1–3000, editorial 200,
  portada solo `https`, sinopsis 4.000 con contador.
- Interruptor "Este libro no tiene ISBN": oculta el ISBN y muestra un `fieldset` con los motivos
  "Autoeditado", "Antiguo" y "Desconocido".
- Errores junto al campo con icono, borde `--border-strong` y texto; foco en el primero.
- Acciones: "Guardar libro" o "Guardar cambios" y "Cancelar". Durante el envío, botón
  deshabilitado y texto de progreso.
- Confirmación en línea al intentar salir con cambios: "Salir sin guardar" y "Seguir editando".

### Copy principal

| Elemento | Texto |
| --- | --- |
| Título del listado | Tu biblioteca |
| Subtítulo | Cada libro, con su ISBN comprobado y su estado a la vista. |
| Vacío | Tu biblioteca está vacía · Añade el primer libro para empezar a comprobar ISBN. |
| Sin resultados | No hay libros que coincidan · Prueba con otra búsqueda o quita los filtros. |
| Error de listado | No se pudo cargar la biblioteca. |
| Ficha inexistente | Este libro no existe · Puede que se haya eliminado. |
| Ruta inexistente | Esta página no existe. |
| Validación | Verificado · Discrepancia · No encontrado · Sin ISBN |
| Motivos sin ISBN | Autoeditado · Antiguo · Desconocido |
| Formulario | Añadir libro · Editar libro · Guardar libro · Guardar cambios · Cancelar |
| ISBN | Comprobar ISBN · Usar datos del registro · Mantener los míos |
| Borrado | Eliminar · Confirmar eliminación · Cancelar |
| Salida | Tienes cambios sin guardar · Salir sin guardar · Seguir editando |
| Éxito | Libro creado · Cambios guardados · Libro eliminado |

### Accesibilidad y responsive

- Un `h1` por pantalla, jerarquía de `h2` para secciones y `fieldset`/`legend` en autoría y
  motivos.
- `aria-live="polite"` para el resultado de la comprobación, el resultado del borrado y los
  cambios de página; `role="alert"` solo para errores de envío.
- Foco visible en todos los controles; objetivos táctiles de 40×40 px; iconos con `aria-label`.
- Sin `outline: none` sin sustituto; sin dependencia exclusiva del color.
- Puntos de control 375, 768 y 1280 px; sin scroll horizontal; tablas de diferencias como pares
  etiqueta/valor en móvil.
- `prefers-reduced-motion` desactiva transiciones no esenciales.

## Decisiones y alternativas descartadas

| Decisión | Por qué | Alternativa descartada |
| --- | --- | --- |
| Router de datos con `createBrowserRouter`, sin loaders | TanStack Query es el único dueño del estado de servidor (AGENTS) | Loaders de React Router: duplican caché y estados de carga |
| Sin store global | Todo el estado de servidor vive en TanStack Query y el de formulario en react-hook-form | Zustand/Redux: dependencia y estado duplicado |
| `http.ts` como única salida | Facilita validar respuestas, mapear errores y comprobar que no hay llamadas a proveedores | `fetch` disperso en componentes |
| `zodResolver` sobre el esquema compartido y `noIsbn` fuera del formulario | Se usa el adaptador aprobado y no se duplican reglas; el interruptor es estado de UI y no rompe `.strict()` | Esquema de formulario paralelo o resolver propio: duplica reglas o añade código sin necesidad |
| Validar respuestas con los esquemas compartidos | Detecta contratos rotos en desarrollo y evita `any` | Confiar en el JSON y castear |
| PATCH con diferencias | Respeta la semántica parcial de la 003 y evita pisar cambios | Enviar el formulario completo |
| Comprobación de ISBN como mutación explícita | Es una acción puntual, no una consulta de pantalla; se controla el gasto de proveedores | `useQuery` dependiente del campo: consultas por pulsación |
| Snapshot de comprobación y marca de obsolescencia | Evita aplicar datos de un ISBN o título que ya cambiaron | Mostrar siempre el último resultado |
| Completar candidatos solo si el campo está vacío | No destruye lo que el usuario ya escribió | Sobrescribir todo |
| Confirmaciones en línea | Coherente con el minimalismo, sin sombras ni capas nuevas | Modal propio o `window.confirm` |
| Sin actualizaciones optimistas | Un solo usuario; se prioriza la verdad del servidor | Quitar filas antes de confirmar: un fallo deja la UI mentirosa |
| Estado del listado en la URL con `push` | Atrás/adelante y enlaces reproducibles | Estado local: se pierde al recargar |
| `placeholderData: keepPreviousData` | Evita parpadeo al paginar o filtrar | Pantalla en blanco entre páginas |
| Mock del módulo HTTP en tests | No añade MSW; los tests no hacen red | MSW: dependencia nueva no aprobada |
| Playwright fuera de esta spec | Testing Library cubre componentes y Chrome DevTools el flujo real | Añadir e2e ahora: más alcance y otra spec |
| Sin `dangerouslySetInnerHTML` | XSS y textos del registro son datos, no HTML | Renderizar descripciones como HTML |

## Seguridad (OWASP)

- **A01**: no hay autorización por diseño (biblioteca única); la UI no inventa propietarios ni
  decide permisos. Los ids se validan con `BOOK_ID_PATTERN` antes de pedir.
- **A02**: no hay secretos en el bundle; solo `VITE_API_URL`. Nada sensible en `localStorage`.
- **A03**: los formularios se validan con los esquemas compartidos y la API vuelve a validar; no se
  construyen consultas en el cliente. Las respuestas se comprueban antes de usarlas.
- **A04**: límites del contrato en inputs (búsqueda 100, sinopsis 4.000, autoría 20, página máxima),
  timeout HTTP de 15 s y sin bucles de reintento.
- **A05/A07**: la API conserva helmet, CORS restringido y rate limit; la UI muestra el `429` sin
  reintentar automáticamente.
- **A09**: no se registran cuerpos, ISBN ni datos personales; los errores visibles son genéricos y
  no incluyen trazas, rutas internas ni mensajes de Mongoose.
- **A10/SSRF**: la única salida es la API. Las portadas solo se aceptan con `https`, se usan como
  `img src` y un fallo muestra el sustituto; el servidor no descarga URLs del usuario.
- **XSS**: React escapa el texto; prohibido `dangerouslySetInnerHTML`; la sinopsis y los datos del
  registro se pintan como texto plano.
- **Enlaces**: cualquier enlace externo usa `rel="noopener noreferrer"`; no hay `target="_blank"`
  automático.
- **Dependencias**: se usa el stack aprobado; la deuda de `pnpm audit` de `zod`/`vitest` es previa
  y se resolverá en la spec de mantenimiento, no aquí.

## Estrategia de tests

- **Unitarios (Vitest)**: parseo y serialización de la URL, paginación tras borrado, diferencias
  de PATCH, mapeo de formulario, resolver de Zod, fusión de candidatos y registro, obsolescencia
  de la comprobación, formatos, etiquetas y mapeo de errores.
- **HTTP**: éxito con sobre, `204`, error con `issues`, JSON inválido, respuesta fuera de contrato,
  timeout y abort.
- **Componentes (Testing Library + user-event)**: fila, badge, controles del listado, paginación,
  confirmación en línea, resumen de validación, panel de ISBN en sus cinco resultados, formulario
  con errores, interruptor sin ISBN, autoría dinámica, contador de sinopsis y guardia de salida.
- **Páginas con API simulada**: listado (carga, vacío, sin resultados, error, éxito, URL, borrado y
  ajuste de página), ficha (carga, 404, error, éxito, borrado), alta (éxito, 409, 400, 503),
  edición (precarga, PATCH con diferencias, sin cambios, cambio de ISBN y error).
- **Sin red real y sin proveedores**: se mockea `books.api.ts` o `fetch`; ningún test llama a
  Open Library ni a Google Books. Sin MSW ni dependencias nuevas.
- **Cobertura funcional**: todos los RF con al menos un test o una comprobación manual documentada;
  los estados de carga, vacío y error se prueban explícitamente.
- **Verificación final**: `pnpm --filter @bookvault/web test`, `check` y `build`; después
  `pnpm test`, `pnpm check` y `pnpm build` en la raíz.

## Riesgos y pendientes

- **Paquete nuevo**: `pnpm install` añadirá dependencias y actualizará el lockfile; está aprobado,
  pero el mantenedor revisará el diff.
- **Shared compilado**: el frontend consume `dist`; los scripts de web compilan shared antes para
  evitar fallos en un clon limpio. Si se prefiere alias a fuente, se decide antes de T1.
- **React Router 7**: se usa el modo librería con `createBrowserRouter` y `RouterProvider` de
  `react-router/dom`; `useBlocker` exige router de datos. Verificado con Context7.
- **TanStack Query 5**: `keepPreviousData` se usa como `placeholderData`; la invalidación se hace
  por claves tipadas. Verificado con Context7.
- **RHF + Zod**: `bookCreateRequestSchema` usa `.default()` y `superRefine`, así que `useForm` debe
  declarar los genéricos de entrada y salida para que `zodResolver` no pierda tipos; los mensajes
  en español se conservan y `mapContractIssues` mueve los errores de motivo al grupo correcto.
- **Fechas**: `Intl` con locale `es-ES`; los tests fijan zona horaria para no depender del equipo.
- **Auditoría**: los avisos actuales de `zod` y `vitest` no se corrigen en esta spec; se anotan al
  cerrar.
- **Chrome DevTools**: la verificación visual y de red se hace en T10, con API y Mongo locales.
- **Depende del mantenedor**: aprobar este plan antes de escribir código; cualquier cambio de
  alcance vuelve a la spec.
