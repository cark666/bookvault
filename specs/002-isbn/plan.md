# Plan 002 — Validación y normalización de ISBN

Spec: [spec.md](./spec.md) · Estado: aprobada

## Alcance

Cubre RF-1 a RF-31: normalización y checksum locales, contrato compartido, consulta a Open
Library y Google Books, caché `isbnLookups`, comparación título/autoría, candidatos puntuados,
estado `no_isbn` y endpoint de validación. No incluye CRUD de libros, interfaz, autenticación ni
despliegue; esas piezas llegan en specs posteriores.

Orden de trabajo: `packages/shared` → contrato/OpenAPI → configuración y middleware de la API →
proveedores → caché → service → endpoint → documentación y validación.

## Fronteras con specs posteriores

- RF-8 (no consultar al teclear), RF-22 (limpiar datos al cambiar el ISBN), RF-23 (descartar una
  respuesta obsoleta) y la parte de guardado de RF-26 son reglas de la futura UI/CRUD. Este plan
  entrega el contrato y helpers puros (`canSaveWithStatus`, `clearRegistryOnIsbnChange`,
  `isLookupForIsbn`) para que las specs 003 y 004 los usen; la verificación visual queda en la
  spec de frontend.
- El endpoint es un `POST` que solo se invoca al enviar el formulario; no existe ningún GET de
  búsqueda que pueda dispararse por pulsación.

## Contratos y datos

### `packages/shared`

- `isbnValidateRequestSchema`: `{ isbn?: string; title: string; authors: string[];
  publishedYear?: number; publisher?: string; noIsbnReason?: 'self_published' | 'old' |
  'unknown' }`, estricto y con límites de longitud.
- `isbnValidationStatusSchema`: `verified | mismatch | not_found | no_isbn | invalid_isbn`.
- `isbnDifferenceSchema`: `{ field: 'title' | 'authors' | 'year' | 'publisher'; submitted:
  string; registry: string }`.
- `isbnCandidateSchema`: proveedor, `isbn13` opcional, título, autoría, año, editorial, portada
  `https` opcional y `score` entre 0 y 1.
- `isbnValidateResponseSchema`: unión discriminada por `status`:
  - `verified` / `mismatch`: `isbn13`, `registryTitle`, `registryAuthors`, `differences`,
    `candidates`, `checkedAt`.
  - `not_found`: `isbn13`, `candidates`, `checkedAt`.
  - `no_isbn`: `isSelfPublished: true`, `noIsbnReason`.
- Constantes compartidas: umbral `0,9`, máximo 5 candidatos, TTL 30 días, timeout 3 s, presupuesto
  8 s, pesos de puntuación y límites de entrada. Sin números mágicos duplicados.
- Funciones puras de ISBN y comparación exportadas desde `@bookvault/shared`.

### OpenAPI

- `POST /api/isbn/validate` con body `isbnValidateRequestSchema`.
- Respuestas: `200` (`verified`, `mismatch`, `no_isbn`), `400` (`invalid_isbn` o validación),
  `404` (`not_found`), `429` (rate limit) y `503` (`providers_unavailable`).
- Se documentan los cinco estados y la diferencia entre `404` y `503`. `no_isbn` se explica como
  resultado de un formulario sin ISBN.
- Swagger sigue disponible solo en `development` y `test`.

### MongoDB

- Colección nueva `isbnLookups`, sin migración porque no hay datos previos.
- Campos: `isbn13`, `source`, `records`, `rawPayload` (JSON serializado) y `fetchedAt`. Los
  candidatos puntuados se derivan con `rankCandidates` en cada consulta; no se cachean para no
  quedar obsoletos al cambiar el título o la autoría.
- Índice único en `isbn13`.
- Índice TTL en `fetchedAt` con `expireAfterSeconds: 2592000` (30 días).
- El service comprueba la edad de `fetchedAt` antes de usar una entrada: el monitor TTL de Mongo
  borra de forma asíncrona y no se debe servir una entrada vencida.
- El JSON crudo se guarda solo en la caché, nunca en `books`.

## Archivos y responsabilidades

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `packages/shared/src/isbn/checksum.ts` | módulo 11/10, conversión ISBN-10→13 y validación local | RF-1…RF-7 |
| `packages/shared/src/isbn/normalize.ts` | limpieza de guiones/espacios, `x` final, ceros a la izquierda | RF-1, RF-5, RF-9 |
| `packages/shared/src/isbn/compare.ts` | normalización de texto, Levenshtein, autores y diferencias | RF-12, RF-30 |
| `packages/shared/src/isbn/scoring.ts` | puntuación, deduplicación y orden de candidatos | RF-13, RF-14 |
| `packages/shared/src/isbn/rules.ts` | helpers de guardado, cambio de ISBN y respuesta vigente | RF-8, RF-22, RF-23, RF-26 |
| `packages/shared/src/schemas/isbn.ts` | contratos Zod y tipos de request/response/estados | RF-4, RF-12, RF-24…RF-28 |
| `packages/shared/src/constants/isbn.ts` | umbral, pesos, TTL, timeouts y límites | RF-12, RF-13, NFR |
| `packages/shared/src/index.ts` | superficie pública del paquete | RF-4, RF-28 |
| `apps/api/src/config/env.ts` | `PROVIDER_TIMEOUT_MS`, `OPEN_LIBRARY_UA`, `GOOGLE_BOOKS_API_KEY` opcional | RF-11, RF-16 |
| `apps/api/src/shared/validate.ts` | middleware de validación Zod para body/query/params | RF-5, RF-29 |
| `apps/api/src/modules/isbn/providers/provider.ts` | interfaz común, `ProviderError` y tipos de registro | RF-10…RF-16 |
| `apps/api/src/modules/isbn/providers/http.ts` | `fetch` con timeout, `redirect: 'error'` y JSON sin `any` | RF-16, RF-29 |
| `apps/api/src/modules/isbn/providers/open-library.ts` | consulta y parseo de Open Library | RF-11, RF-12, RF-15 |
| `apps/api/src/modules/isbn/providers/google-books.ts` | consulta, parseo y candidatos de Google Books | RF-11…RF-15 |
| `apps/api/src/modules/isbn/isbn.model.ts` | esquema Mongoose de `isbnLookups` e índices | RF-17, RF-18 |
| `apps/api/src/modules/isbn/isbn.repository.ts` | lectura/escritura de caché; único que toca el modelo | RF-10, RF-17, RF-18 |
| `apps/api/src/modules/isbn/isbn.service.ts` | orquestación, fallback, comparación, single-flight y reloj | RF-8…RF-23, RF-27 |
| `apps/api/src/modules/isbn/isbn.controller.ts` | traduce el resultado a 200/404/400/503 | RF-15, RF-16, RF-26, RF-27 |
| `apps/api/src/modules/isbn/isbn.routes.ts` | ruta `POST /api/isbn/validate` y rate limit específico | RF-8, RF-29 |
| `apps/api/src/app.ts` | inyección del lookup y montaje de la ruta | RF-8, RF-29 |
| `apps/api/src/main.ts` | construye service, providers y caché con el entorno | RF-11, RF-17 |
| `apps/api/src/docs/openapi.ts` | registra ruta, schemas y respuestas | Contrato |
| `apps/api/.env.example` | variables nuevas con valores de ejemplo sin secretos | RF-11, RF-16 |
| Tests junto al código | unitarios, proveedores simulados, caché real en memoria y Supertest | Todos |

## Lógica pura

- `normalizeIsbn(input: string): NormalizedIsbn | null` → `{ isbn10?, isbn13, sourceFormat }`.
  Acepta guiones/espacios, `x` final, conserva ceros; rechaza prefijo “ISBN”, puntos y barras.
- `isValidIsbn10(value: string): boolean` y `isValidIsbn13(value: string): boolean` con checksum.
- `isbn10ToIsbn13(value: string): string` con prefijo `978` y dígito recalculado.
- `normalizeText(value: string): string` → minúsculas, sin acentos, sin puntuación, espacios
  colapsados.
- `titleSimilarity(a: string, b: string): number` → `1 − Levenshtein / longitud máxima`, entre 0
  y 1.
- `authorsMatch(a: string[], b: string[]): boolean` → palabras normalizadas como conjunto, sin
  importar orden; las iniciales cuentan.
- `classifyRecord(submitted, record)` → `{ status: 'verified' | 'mismatch'; differences }` con el
  umbral y la comparación de autoría.
- `scoreCandidate(submitted, record): number` → pesos de ISBN exacto, título, autoría y año.
- `sortCandidates(candidates): Candidate[]` → deduplica, ordena y recorta a 5.
- `resolveNoIsbn(reason): { status: 'no_isbn'; isSelfPublished: true; noIsbnReason }`.
- `canSaveWithStatus(status): boolean` → `true` para `verified`, `mismatch`, `not_found` y
  `no_isbn`; `false` para `invalid_isbn`.
- `clearRegistryOnIsbnChange(previousIsbn13, nextIsbn13, registry)` → conserva el registro solo si
  el ISBN no cambió; si cambió, devuelve `registryTitle`/`registryAuthors` vacíos y
  `differences: []`.
- `isLookupForIsbn(lookup, currentIsbn13): boolean` → permite a la futura UI descartar una
  respuesta que llegó después de cambiar el ISBN.

Ninguna de estas funciones usa red, Mongoose, Express ni el reloj. El service recibe `now:
() => Date` para que la caché y `checkedAt` sean deterministas en tests.

## Algoritmo (pseudocódigo)

```
POST /api/isbn/validate:
  body = validar con Zod
  si no hay isbn:
    si no hay motivo válido -> 400 invalid_no_isbn_reason
    responder 200 no_isbn + isSelfPublished
  normalizado = normalizeIsbn(isbn)
  si inválido -> 400 invalid_isbn (sin consultar ni cachear)
  cache = repository.findFresh(isbn13, now, 30 días)
  si cache vigente -> construir respuesta con los datos actuales del formulario
  si no:
    resultado = singleFlight(isbn13, consultarProveedores)
    responder según estado

consultarProveedores(isbn13):
  completados = 0
  registros = []
  bruto = {}
  olExacto = false
  intentar Open Library con timeout de 3 s
    si responde: completados++; guardar registros y bruto
      olExacto = hay registro con isbn13 exacto
  si no olExacto y queda presupuesto:
    intentar Google Books
      si responde: completados++; guardar registros y bruto
  si completados == 0 -> 503 providers_unavailable (no cachear)
  elegir el mejor registro con isbn13 exacto
  si no hay exacto -> not_found (404) con candidatos de otras ediciones
  si hay exacto -> classifyRecord -> verified/mismatch
  upsert en isbnLookups (solo resultados concluyentes)
  construir respuesta con checkedAt UTC
```

Reglas del algoritmo:

- Open Library es la única fuente si devuelve un registro con el ISBN consultado; Google Books
  solo se consulta si no hay registro exacto o si Open Library falla.
- Si un proveedor completa una consulta y el otro falla, el resultado es `not_found` cuando no
  hay registro exacto; `503` solo si ningún proveedor completó una consulta válida.
- Los registros con ISBN distinto se muestran como candidatos, pero no producen `verified`.
- `mismatch`, `not_found` y `no_isbn` son resultados guardables; `invalid_isbn` y `503` no.
- La caché guarda registros y candidatos, nunca el estado calculado: el estado depende del
  título y la autoría actuales y se recalcula al leer la caché.

## Interfaz

- `POST /api/isbn/validate`.
- Body:
  ```json
  {
    "isbn": "0-306-40615-2",
    "title": "El nombre de la rosa",
    "authors": ["Umberto Eco"],
    "publishedYear": 1980,
    "publisher": "Bompiani"
  }
  ```
  `isbn` y `noIsbnReason` son excluyentes; si falta el ISBN, el motivo es obligatorio. Año y
  editorial son opcionales y solo generan diferencias informativas.
- `200` con `verified` o `mismatch`: datos del registro, diferencias, candidatos y `checkedAt`.
- `200` con `no_isbn`: `isSelfPublished: true` y el motivo elegido.
- `404` con `not_found`: ISBN válido, sin registro exacto; incluye candidatos si existen.
- `400` con `invalid_isbn` o error de validación; el cuerpo sigue `{ error: { code, message,
  details? } }`.
- `429` si se supera el cupo específico de ISBN.
- `503` con `providers_unavailable`; nunca se disfraza de `not_found`.
- Sin interfaz visual en esta spec. La futura pantalla mostrará el estado con icono y texto y
  anunciará el resultado con `aria-live="polite"`.

## Decisiones y alternativas descartadas

| Decisión | Por qué | Alternativa descartada |
| --- | --- | --- |
| `POST /api/isbn/validate` | el formulario envía ISBN opcional, título, autoría y motivo; permite devolver los cinco estados y documentar `no_isbn` en un solo contrato | `GET /api/isbn/:isbn` con títulos en query (no puede expresar `no_isbn` y alarga la URL) |
| Caché de registros, no de estados | `verified`/`mismatch` dependen del formulario actual; el estado se recalcula | cachear el estado y quedar obsoleto al corregir el título |
| Índice TTL + comprobación en el service | Mongo borra de forma asíncrona; una entrada vencida no debe servirse | confiar solo en el TTL de Mongo |
| `rawPayload` como string JSON | evita `any`/`Mixed` y mantiene TypeScript estricto | `Schema.Types.Mixed` con tipos débiles |
| Proveedores secuenciales | menos llamadas y respeta el límite de las APIs; Open Library suele bastar | consultar ambos siempre en paralelo |
| `404` para `not_found` | la API distingue “no existe” de “no puedo consultar” (`503`) | `200` con `status: not_found` |
| Single-flight en memoria | evita duplicar llamadas simultáneas sin añadir infraestructura | bloqueo distribuido en Mongo (fuera de alcance) |
| Puntuación ponderada | ordena candidatos de forma reproducible y testeable | orden de llegada del proveedor |
| Sin reintentos automáticos | un reintento multiplica la espera y el consumo de cuota | reintentar 2 veces cada proveedor |
| `coverUrl` solo `https` | evita contenido mixeado y URLs inseguras | aceptar `http` y confiar en el navegador |
| Sin dependencias nuevas | Node 24 trae `fetch` y `AbortSignal.timeout`; el stack ya tiene Zod y Mongoose | cliente HTTP o librería de similitud externa |

## Seguridad (OWASP)

- **A01**: no hay autenticación porque hay una única biblioteca; el endpoint solo lee datos
  públicos de ISBN y no expone operaciones de escritura de libros.
- **A02**: la clave de Google Books vive en `apps/api/.env`, nunca en el cliente ni en logs; los
  errores no incluyen la URL con `key`.
- **A03**: body, query y params validados con Zod; límites de longitud; el ISBN canónico solo
  contiene dígitos.
- **A04**: timeout por proveedor, presupuesto total, body limitado a 100 kb y máximo de 5
  candidatos.
- **A05**: `helmet`, CORS restringido y Swagger desactivado en producción se mantienen.
- **A07**: rate limit global y límite específico más estricto en `/api/isbn/validate`.
- **A09**: logs con proveedor, resultado y latencia; sin títulos, autoría, cuerpos crudos, claves
  ni URLs completas.
- **A10**: solo URLs fijas `https` de Open Library y Google Books, `redirect: 'error'`, sin URLs
  del usuario; `coverUrl` solo `https`.
- **Errores**: `AppError` y el handler global; sin stack traces ni detalles de Mongoose.

## Estrategia de tests

- **Shared, unitarios**: checksum ISBN-10/13, `X`, un dígito cambiado, guiones/espacios, `x`
  minúscula, ceros a la izquierda, conversión y mismo `isbn13` para ambas formas; similitud de
  título con acentos/puntuación; autores en distinto orden; puntuación, deduplicación y tope de
  5; `canSaveWithStatus`, `clearRegistryOnIsbnChange` e `isLookupForIsbn`.
- **Proveedores, unitarios con fixtures**: respuesta válida, sin resultados, timeout, `5xx`,
  `429`, JSON ilegible, campos ausentes y portada `http`.
- **Service, unitarios con fakes**: caché vigente/vencida, Open Library con registro exacto,
  Open Library sin registro y Google con registro, Open Library caída y Google sin registro,
  ambos caídos (`503`), resultado mixto (`not_found`), invalid ISBN, `no_isbn`, single-flight y
  respuesta obsoleta descartada.
- **Caché, integración con `mongodb-memory-server`**: upsert, lectura fresca, entrada vencida
  ignorada, índice único e índice TTL declarado.
- **HTTP, Supertest**: 200 `verified`, 200 `mismatch`, 200 `no_isbn`, 404 `not_found`, 400
  `invalid_isbn`, 400 sin motivo, 429 y 503; cuerpo de error sin detalles internos.
- **OpenAPI**: `/openapi.json` incluye la ruta, el body y las respuestas; `/docs` sigue solo en
  desarrollo/test.
- **Manual**: un ISBN real verificado, uno con discrepancia, uno no encontrado y un ISBN con
  checksum erróneo; simular proveedor caído; inspeccionar `isbnLookups` e índices con MongoDB
  MCP. Sin Chrome DevTools porque no hay UI en esta spec.

## Riesgos y pendientes

- Open Library o Google Books pueden cambiar su respuesta; los fixtures y el fallback limitan el
  impacto, pero conviene revisar el parseo con datos reales.
- Sin clave de Google Books la cuota es menor; el respaldo puede fallar más y producir `503`.
- El monitor TTL de Mongo no es inmediato; la comprobación de edad en el service es obligatoria.
- El single-flight es por proceso; con varias instancias podría haber llamadas duplicadas. Se
  resuelve en la spec de despliegue si hace falta.
- `POST /api/isbn/validate` sustituye al ejemplo `GET /api/isbn/:isbn` de `AGENTS.md`; si el
  mantenedor prefiere mantener la ruta GET, se añade como alias de solo lectura sin duplicar la
  lógica.
- La integración con el CRUD de libros y la UI se valida en las specs 003 y 004; aquí solo se
  deja el contrato y el módulo.
- No se añaden dependencias; si el parseo o la similitud exigen una librería, se pregunta antes.
