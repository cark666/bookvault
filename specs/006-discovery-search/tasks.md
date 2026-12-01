# Tareas 006 — Búsqueda externa y alta desde resultados

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Estado: implementada

Reglas: una tarea cada vez, test primero en rojo, `pnpm test` y `pnpm check` en verde antes de
marcarla, 20–30 min por tarea y ninguna tarea fuera de la spec. Si una tarea se alarga, se parte en
dos antes de seguir. No se empieza ninguna tarea hasta que el mantenedor apruebe el plan y estas
tareas.

## Tareas

- [x] **T1. Contratos compartidos y constantes.** RF-3, RF-21, RF-24
  - Hecho cuando: existen `constants/discovery.ts` y `schemas/discovery.ts` con modos, página,
    ventana de 40 por fuente, rate limit, query, resultado, meta y respuesta; los tipos se exportan
    desde `@bookvault/shared`; los tests cubren defaults, límites, ISBN de modo `isbn`, resultado
    con una y dos fuentes y rechazo de campos extra; `pnpm --filter @bookvault/shared test` y
    `pnpm check` en verde.

- [x] **T2. Mezcla, deduplicación y paginación puras.** RF-16…RF-20, RF-24, RF-25
  - Hecho cuando: `mergeDiscoveryResults` intercala por turnos, deduplica por ISBN o por
    título+autoría, fusiona campos ausentes y acumula `providers`; `markAlreadyInLibrary` no muta y
    marca solo los ISBN existentes; `buildDiscoveryPage` corrige una página fuera de rango y añade
    `truncated`/`degraded`; hay tests de mismo ISBN, mismo título con ISBN distintos, sin ISBN,
    fusión, orden, vacío y página fuera de rango; `pnpm test` y `pnpm check` en verde.

- [x] **T3. Búsqueda en Open Library y Google Books.** RF-6, RF-8, RF-9, RF-13, RF-21
  - Hecho cuando: los dos proveedores exponen `search({ mode, term, limit })` sin cambiar `lookup`;
    Open Library usa `title`/`author` y campos acotados; Google Books usa `intitle`/`inauthor`,
    `maxResults` y `printType=books`; se codifica el texto y se escapan comillas y barras; se
    normaliza el ISBN (10/13), se descartan ISBN inválidos, títulos vacíos y portadas no `https`;
    `total` sale de `num_found`/`totalItems`; los tests usan fixtures y cubren acierto, cero
    resultados, timeout y respuesta ilegible sin red real; `pnpm test` y `pnpm check` en verde.

- [x] **T4. `lookup` ISBN y consulta de ISBN existentes.** RF-7, RF-22
  - Hecho cuando: `IsbnValidationService.lookup(isbn13)` reutiliza la caché y el single-flight y
    devuelve `found`, `not_found` o `providers_unavailable` sin cambiar `validate`; el repositorio
    de libros expone `findExistingIsbns` con una consulta `$in` que solo proyecta `isbn13`; hay
    tests de caché, sin caché, sin resultados, proveedores caídos, error inesperado y consulta de
    ISBN existentes; `pnpm test` y `pnpm check` en verde.

- [x] **T5. Service de descubrimiento.** RF-6…RF-26
  - Hecho cuando: el service valida el modo, consulta ambas fuentes en paralelo para título/autoría
    y usa `lookup` para ISBN; marca `degraded` si una fuente cae y responde `503` solo si caen las
    dos; calcula `truncated`; mezcla, deduplica, pagina y marca `alreadyInLibrary`; el modo ISBN
    pone el registro exacto primero; un error inesperado de proveedor no se confunde con una caída;
    hay tests de los casos anteriores con proveedores y biblioteca simulados; `pnpm test` y
    `pnpm check` en verde.

- [x] **T6. Ruta, controller, wiring, rate limit y OpenAPI.** RF-1…RF-15
  - Hecho cuando: `GET /api/discovery/search` valida la query con el esquema compartido, responde
    `200` con resultados o vacío, `400` de query o `invalid_isbn`, `429` y `503`, y aplica el rate
    limit de 10/min; `app.ts` y `main.ts` montan el service compartiendo las instancias de los
    proveedores; OpenAPI documenta ruta, parámetros, `200`, `400`, `429` y `503`, con ejemplos de
    `providers`, `alreadyInLibrary`, `truncated` y `degraded`; los tests de ruta y OpenAPI están en
    verde.

- [x] **T7. Cliente web, query, URL y payload.** RF-1, RF-2, RF-27, RF-28, RF-40, RF-41
  - Hecho cuando: `discovery.api.ts` llama por `lib/http.ts` y valida con el esquema compartido;
    `useDiscoverySearch` usa `enabled` y `keepPreviousData`; `discovery-query.ts` parsea y serializa
    `q`, `by` y `page`, descarta inválidos y corrige la página; `toAddPayload` incluye ISBN o exige
    motivo y nunca envía validación; las claves de query están centralizadas; hay tests de API,
    parser, payload y claves; `pnpm test` y `pnpm check` en verde.

- [x] **T8. Pantalla de búsqueda.** RF-39…RF-44, RF-46, RF-50, RF-51
  - Hecho cuando: `/discover` tiene formulario con modos, campo, botón “Buscar”, envío explícito y
    URL como fuente de verdad; cubre inicial, carga con esqueletos, vacío, sin resultados, error,
    `429`, `503`, truncado y degradado; muestra filas con portada, título, autoría, año, editorial,
    ISBN, badges de proveedor y duplicado; pagina con anterior/siguiente y contador; actualiza el
    título del documento; tests de estados, URL y paginación en verde.

- [x] **T9. Alta directa desde resultados.** RF-27…RF-38, RF-45
  - Hecho cuando: “Añadir” con ISBN envía `POST /api/books` con los datos del resultado y muestra el
    estado devuelto con enlace a la ficha; sin ISBN despliega el `fieldset` de motivos y no permite
    añadir sin motivo; `409 isbn_exists` marca “Ya en tu biblioteca”; `400`, `429`, `503` y red
    conservan el resultado y ofrecen reintentar; se impiden envíos duplicados; el listado se
    invalida y la fila queda como añadida; tests de todos los casos en verde.

- [x] **T10. Entrada, responsive, accesibilidad, verificación y documentación.** RF-39, RF-46…RF-51
  - Hecho cuando: el listado muestra “Buscar en fuentes” y navega a `/discover`; la pantalla se
    comprueba a 375, 768 y 1280 px sin scroll horizontal; foco visible, labels, `aria-live` y
    objetivos de 40×40; `pnpm test`, `pnpm check` y `pnpm build` en verde en la raíz; Chrome
    DevTools recorre búsqueda por los tres modos, mezcla, una fuente caída, ambas caídas, truncado,
    alta con ISBN, sin ISBN, `409`, `429`, `503` y responsive, con consola limpia y sin peticiones
    del navegador a los proveedores; MongoDB MCP confirma que no hay colecciones ni índices nuevos;
    `pnpm audit` se anota con la deuda existente; `MEMORY.md`, `docs/HANDOFF.md`,
    `docs/09_CHANGELOG.md`, `DESIGN.md` y el informe de la spec actualizados; cambios sin commitear.
  - Resultado: verificado sobre `bookvault-spec006` (base desechable, 1 libro `verified`) y
    restaurada la API sobre `bookvault`. Chrome: enlace desde el listado, búsqueda por ISBN y
    autoría, mezcla OL+GB, truncado, alta directa con `verified`, ficha, listado y duplicado;
    consola limpia y XHR solo a `localhost:4000`; 375 y 1280 sin scroll horizontal. MongoDB: solo
    `books` e `isbnLookups`, índice único parcial `isbn13_1` y TTL `fetchedAt_1` (2592000 s).
    `pnpm test` en serie: 571 tests. Informe: `docs/informes/2026-12-01-spec-006-discovery.md`.

## Validación

- [x] `pnpm test` (en serie por el límite de memoria de `mongodb-memory-server`) y `pnpm check` en
  verde en los paquetes afectados.
- [x] `pnpm --filter @bookvault/web build` sin errores.
- [x] `pnpm build` en la raíz sin errores.
- [x] OpenAPI actualizado y `/openapi.json` válido.
- [x] Verificación con Chrome DevTools y MongoDB MCP.
- [x] Sin peticiones XHR/fetch del navegador a Open Library ni Google Books; las portadas se cargan
  como imágenes desde sus CDN.
- [x] Sin colecciones, campos ni índices nuevos en MongoDB.
- [x] Spec y `MEMORY.md` actualizados; cambios sin commitear y sin tocar el índice.
