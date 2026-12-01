# Tareas 004 — Interfaz de la biblioteca

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Estado: implementada

Reglas: una tarea cada vez, test primero en rojo, `pnpm test` y `pnpm check` en verde antes de
marcarla, 20–30 min por tarea y ninguna tarea fuera de la spec. Si una tarea se alarga, se parte en
dos antes de seguir. No se empieza ninguna tarea hasta que el mantenedor apruebe el plan.

## Tareas

- [x] **T1. Paquete web, tooling, tokens y estilos globales.** RF-53, RF-55, RF-56
  - Hecho cuando: existe `apps/web` con React 19, Vite, React Router 7, TanStack Query 5,
    react-hook-form + adaptador de Zod, CSS Modules, Geist, Lucide, Vitest, jsdom y Testing Library;
    `pnpm install` actualiza el lockfile sin `npm` ni `yarn`; `vite.config.ts` y `vitest.setup.ts`
    arrancan; `tokens.css` contiene los valores de `DESIGN.md` y `global.css` el reset, la
    tipografía, el foco visible y `prefers-reduced-motion`; un test de humo renderiza un componente
    con Testing Library; `pnpm --filter @bookvault/web test`, `check` y `build` en verde.

- [x] **T2. Cliente HTTP, errores, formato, shell y rutas.** RF-1…RF-9, RF-51, RF-59
  - Hecho cuando: `http.ts` es la única salida de red, aplica timeout/abort y valida el sobre de
    error; `ApiError` mapea `validation_error`, `invalid_isbn`, `isbn_exists`, `book_not_found`,
    `providers_unavailable`, `too_many_requests`, red y respuesta inválida a mensajes en español;
    `query-keys.ts` centraliza las claves; los helpers de fecha, autoría, ISBN y etiquetas tienen
    tests; el shell muestra marca, "Biblioteca" y "Añadir libro"; las rutas `/`, `/books/new`,
    `/books/:id`, `/books/:id/edit` y `*` renderizan; el título del documento y el foco de ruta
    funcionan; ningún test hace red real.

- [x] **T3. Listado de solo lectura y estados.** RF-9, RF-10, RF-11, RF-16, RF-19, RF-20, RF-21
  - Hecho cuando: el listado pide la primera página con `page=1`, `limit=20` y `sort=created_desc`;
    cada fila muestra portada o sustituto, título con elipsis, autoría, ISBN, badge de estado y
    acciones con `aria-label`; pulsar la fila abre la ficha y las acciones no navegan; el contador
    y la paginación anterior/siguiente reflejan los metadatos y deshabilitan cuando no aplican; se
    prueban carga con esqueletos, catálogo vacío, error con "Reintentar" y éxito; `aria-busy` y
    `role="status"` donde corresponda; `pnpm --filter @bookvault/web test` y `check` en verde.

- [x] **T4. Búsqueda, filtros, orden, URL y borrado en el listado.** RF-12…RF-18, RF-22
  - Hecho cuando: el buscador se envía con botón o Enter y nunca por pulsación; estado y orden se
    eligen entre los valores del contrato; cambiar cualquiera vuelve a la página 1; la URL refleja
    `q`, `status`, `sort` y `page` con `push` y atrás/adelante restaura el estado; los parámetros
    inválidos se normalizan con `replace`; una página fuera de rango se corrige a la última; el
    estado de sin resultados es distinto del catálogo vacío y ofrece "Limpiar búsqueda"; el borrado
    con confirmación en línea elimina, invalida el listado, anuncia el resultado y retrocede de
    página si era el último elemento; tests de URL, filtros, sin resultados y borrado en verde.

- [x] **T5. Ficha completa y bloque de validación.** RF-23…RF-29
  - Hecho cuando: la ficha muestra portada, título, autoría, ISBN en Geist Mono, año, editorial,
    sinopsis en texto plano, fechas y acciones; `verified`, `mismatch`, `not_found` y `no_isbn` se
    presentan con badge, icono, texto, fecha y diferencias o motivo según corresponda; las
    diferencias se leen como pares etiqueta/valor y se apilan en móvil; un id inválido no hace
    petición y muestra no encontrado; la carga usa esqueletos y el error ofrece "Reintentar"; el
    borrado desde la ficha confirma, navega al listado y anuncia; tests de los cuatro estados y de
    404 en verde.

- [x] **T6. Formulario: modelo, campos y edición.** RF-30…RF-32, RF-43…RF-48, RF-50
  - Hecho cuando: el formulario de alta parte vacío y el de edición precarga los datos del libro;
    incluye título, autoría dinámica (0–20), ISBN, año, editorial, portada, sinopsis con contador
    de 4.000 y el interruptor "Este libro no tiene ISBN" con los tres motivos; el formulario usa
    `zodResolver(bookCreateRequestSchema)` y el interruptor `noIsbn` vive fuera de los valores para
    no romper `.strict()`; `mapContractIssues` mueve los errores de motivo al grupo correcto; los
    errores aparecen junto al campo y el foco va al primero; `toUpdateRequest` convierte vacíos,
    aplica `null` al limpiar y calcula solo los campos modificados; un formulario sin cambios no
    envía PATCH; cambiar solo el motivo envía `isbn: null` con el motivo, como exige el esquema;
    ISBN y motivo son excluyentes; la portada solo acepta `https`; cambiar o quitar el ISBN muestra
    el aviso de descarte; tests de modelo, issues, diferencias y campos en verde.

- [x] **T7. Comprobación de ISBN, diferencias y candidatos.** RF-33…RF-38, RF-52, RF-59
  - Hecho cuando: "Comprobar ISBN" exige título e ISBN y hace una sola petición por acción; el
    panel anuncia con `aria-live` los estados `verified`, `mismatch`, `not_found`, `invalid_isbn` y
    `providers_unavailable`; `verified` completa solo campos vacíos; `mismatch` ofrece "Usar datos
    del registro" y "Mantener los míos" sin sustituir sin confirmación; `not_found` muestra hasta
    cinco candidatos con proveedor y puntuación y elegir uno completa solo campos vacíos sin tocar
    el ISBN; cualquier cambio en los datos comprobados marca el resultado como obsoleto; los
    errores `429`/`503`/red conservan el formulario y ofrecen reintentar; ningún test ni código del
    navegador llama a Open Library o Google Books.

- [x] **T8. Guardado, errores y caché.** RF-39…RF-44, RF-51, RF-59
  - Hecho cuando: el alta hace `POST /api/books` y el edición un `PATCH` con solo diferencias; el
    botón se deshabilita mientras hay una escritura y no se permiten envíos duplicados; el éxito
    actualiza la ficha en caché, invalida el listado, resetea el formulario y navega a la ficha con
    aviso; `400 validation_error` mapea `issues` a campos y enfoca el primero; `invalid_isbn` marca
    el ISBN; `409 isbn_exists` conserva los datos y muestra el error junto al ISBN; `429`, `503` y
    red conservan el formulario con un aviso y "Reintentar"; un ISBN invalidado por la comprobación
    no permite guardar hasta corregirlo; tests de alta, edición, duplicado, campos inválidos y
    proveedor caído en verde.

- [x] **T9. Cambios sin guardar, accesibilidad y responsive.** RF-6, RF-8, RF-25, RF-49, RF-52…RF-58
  - Hecho cuando: `useBlocker` impide salir con cambios (incluido el interruptor sin ISBN) y
    muestra "Salir sin guardar / Seguir editando" en línea; `beforeunload` cubre recarga y cierre;
    guardar resetea antes de navegar;
    el foco se gestiona al abrir, cerrar y confirmar borrados; `aria-live` anuncia comprobación,
    borrado y paginación; todos los controles tienen label, foco visible y objetivo de 40×40 px;
    el listado, la ficha y el formulario se comprueban a 375, 768 y 1280 px sin scroll horizontal;
    `prefers-reduced-motion` desactiva transiciones no esenciales; no hay hex, sombras, gradientes
    fuera del halo, estilos en línea ni `!important`; tests de guardia, foco y estados en verde.

- [x] **T10. Verificación y cierre.** Todos
  - Hecho cuando: `pnpm test`, `pnpm check` y `pnpm build` en verde en todo el monorepo;
    `pnpm --filter @bookvault/web build` sin errores; con Mongo y API locales, Chrome DevTools
    recorre listado vacío, alta `verified`, alta `mismatch`, alta `not_found` con candidato, alta
    sin ISBN, búsqueda, filtro, orden, paginación, ficha, edición con cambio de ISBN, quitar ISBN,
    borrado con confirmación, `409`, `429` y `503`; la consola está limpia y la pestaña de red no
    muestra peticiones a Open Library ni a Google Books; responsive a 375 y 1280 px; MongoDB MCP
    confirma el `validation.status` y el índice de `isbn13`; `pnpm audit` se anota con la deuda
    existente; `MEMORY.md` y `HANDOFF.md` actualizados; cambios sin commitear y sin tocar el índice.
  - Resultado: verificado sobre `bookvault-spec004` (base desechable). La verificación encontró y
    corrigió dos fallos: Mongoose colaba sus campos internos en `differences` del alta y el `404` de
    `not_found` se trataba como error en el cliente. `not_found` sin candidatos (Open Library no
    devolvió ediciones alternativas); la lista de candidatos queda cubierta por los tests de T7.
    Informe: `docs/informes/2026-12-01-t10-verificacion.md`.

## Validación

- [x] `pnpm test` y `pnpm check` en verde en los paquetes afectados.
- [x] `pnpm --filter @bookvault/web build` sin errores.
- [x] OpenAPI sin cambios (esta spec no modifica el contrato).
- [x] Verificación con Chrome DevTools y MongoDB MCP.
- [x] Sin peticiones del navegador a proveedores de ISBN.
- [x] Spec y `MEMORY.md` actualizados; cambios sin commitear.
