# Tareas 002 — Validación y normalización de ISBN

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Estado: en curso

Reglas: una tarea cada vez, test primero en rojo, `pnpm test` y `pnpm check` en verde antes de
marcarla, 20–30 min por tarea y ninguna tarea fuera de la spec. Si una tarea se alarga, se parte
en dos antes de seguir.

## Tareas

- [x] **T1. Núcleo ISBN en `shared`.** RF-1…RF-7, RF-30
  - Hecho cuando: `normalizeIsbn`, `isValidIsbn10`, `isValidIsbn13` e `isbn10ToIsbn13` aceptan
    `0-306-40615-2` y `978-0-306-40615-7` como el mismo `isbn13`, aceptan `X`/`x` final y ceros a
    la izquierda, rechazan un dígito cambiado, prefijo “ISBN”, puntos, barras y longitudes
    incorrectas; tests del paquete en verde.

- [x] **T2. Contratos, constantes y comparación.** RF-4, RF-12…RF-14, RF-24…RF-28, RF-30, RF-31
  - Hecho cuando: los esquemas Zod de request/response/estados existen y rechazan cuerpos
    inválidos; `titleSimilarity` ignora mayúsculas, acentos y puntuación; `authorsMatch` acepta
    “J. R. R. Tolkien” y “Tolkien, J. R. R.”; `scoreCandidate` ordena y deduplica candidatos, y el
    resultado se recorta a 5; `canSaveWithStatus`, `clearRegistryOnIsbnChange` e
    `isLookupForIsbn` cubren las reglas de guardado, edición y respuesta obsoleta; umbral, pesos,
    TTL y límites viven en constantes compartidas.

- [x] **T3. Entorno y middleware de validación.** RF-5, RF-11, RF-16, RF-29
  - Hecho cuando: `PROVIDER_TIMEOUT_MS` (3 s por defecto), `OPEN_LIBRARY_UA` y
    `GOOGLE_BOOKS_API_KEY` opcional se validan al arrancar; `.env.example` los documenta;
    `validateBody` responde `400` con `{ error: { code, message, details } }` sin volcar valores
    secretos; tests de entorno y middleware en verde.

- [x] **T4. Proveedor Open Library.** RF-10…RF-12, RF-15, RF-16, RF-29
  - Hecho cuando: la interfaz común de proveedor y el `fetch` con timeout/`redirect: 'error'`
    existen; Open Library se consulta en su URL fija con `OPEN_LIBRARY_UA`; los fixtures cubren
    respuesta válida, sin resultados, timeout, `5xx`, `429` y JSON ilegible; las portadas `http`
    se descartan y no se filtra la URL en errores.

- [x] **T5. Proveedor Google Books.** RF-11…RF-15
  - Hecho cuando: Google Books se consulta solo como respaldo con `maxResults` acotado; el parseo
    obtiene título, autoría, año, editorial y portada `https`; una respuesta con varias ediciones
    produce candidatos puntuados, sin autoseleccionar el primero; fixtures de éxito, vacío,
    timeout, `429` y JSON ilegible en verde.

- [x] **T6. Caché `isbnLookups`.** RF-10, RF-17, RF-18, NFR de caché
  - Hecho cuando: el modelo Mongoose declara índice único en `isbn13` e índice TTL de 30 días en
    `fetchedAt`; el repository hace upsert y solo devuelve entradas frescas; el JSON crudo se
    guarda como string; la prueba con `mongodb-memory-server` cubre alta, lectura, expiración e
    índices, y `pnpm --filter @bookvault/api check` sigue en verde.

- [x] **T7. Service de validación.** RF-8…RF-23, RF-27
  - Hecho cuando: con proveedores y caché falsos se cubren caché vigente/vencida, Open Library
    con registro exacto (sin llamar a Google), Open Library sin registro exacto y Google con
    registro, Open Library caída y Google sin registro, ambos caídos (`503`), resultado mixto
    (`not_found`), `invalid_isbn`, `no_isbn`, comparación `verified`/`mismatch`, límite de 5
    candidatos y single-flight; ningún test hace red real.

- [x] **T8. Endpoint y cableado.** RF-8, RF-15, RF-16, RF-26, RF-27, RF-29
  - Hecho cuando: `POST /api/isbn/validate` responde `200` (`verified`, `mismatch`, `no_isbn`),
    `400`, `404`, `429` y `503` con el cuerpo de error acordado; el rate limit específico se
    activa; `createApp` recibe el lookup inyectado y `main.ts` construye service, providers y
    caché; Supertest cubre todos los códigos y `/health` sigue intacto.

- [x] **T9. OpenAPI y documentación del contrato.** Contrato
  - Hecho cuando: `/openapi.json` contiene `POST /api/isbn/validate`, el body, los cinco estados,
    las respuestas `200`, `400`, `404`, `429` y `503`, y ejemplos sin datos personales; el test de
    OpenAPI lo comprueba; Swagger sigue desactivado fuera de desarrollo y test.

- [x] **T10. Validación y cierre.** RF-1…RF-31 del módulo
  - Hecho cuando: `pnpm test`, `pnpm check` y `pnpm build` terminan en 0; la demo manual con un
    ISBN real verificado, uno con discrepancia, uno no encontrado y un checksum erróneo funciona;
    un proveedor caído simulado devuelve `503` y no `not_found`; MongoDB MCP confirma el documento
    en `isbnLookups` y los índices único/TTL; la spec pasa a `implementada` y `MEMORY.md`,
    `HANDOFF.md` y el changelog quedan actualizados. La integración visual y el guardado real de
    libros se validan en las specs 003 y 004 con los helpers de este módulo.

## Validación

- [x] `pnpm test` y `pnpm check` en verde en los paquetes afectados.
- [x] `pnpm --filter @bookvault/api build` sin errores.
- [x] OpenAPI actualizado y `/openapi.json` válido con la ruta y los cinco estados.
- [x] Verificación manual con proveedores reales y caída simulada; MongoDB MCP para `isbnLookups`
      e índices. Chrome DevTools no aplica: no hay UI en esta spec.
- [x] Spec y `MEMORY.md` actualizados; cambios sin commitear.

## Nota de seguridad pendiente

- `pnpm audit` detecta una vulnerabilidad alta en `zod` (<4.6.6) y dos críticas de desarrollo en
  `vitest`/`tinypool`. Corregirlas exige un salto mayor (`zod` 4 + `zod-to-openapi` 9 + `vitest` 5),
  fuera del alcance de esta spec. Queda registrado para una spec de mantenimiento.
