# Informe — T10: verificación y cierre de la spec 004

**Fecha:** 01/12/2026 · **Spec:** 004-frontend · **Estado:** implementada

## 1. Qué pretendía la tarea

T10 no añadía funcionalidad: era el cierre de la spec 004. Había que demostrar, con tests y con el
navegador, que el recorrido completo funciona de punta a punta —catálogo vacío, alta `verified`,
`mismatch`, `not_found`, sin ISBN, búsqueda, filtro, orden, paginación, ficha, edición con cambio de
ISBN, quitar ISBN, borrado, `409`, `429` y `503`— y que la interfaz no llama nunca a Open Library ni
a Google Books. Y, como pasa siempre en una verificación de verdad, aparecieron dos fallos que los
tests no veían porque cada capa se probaba por separado.

## 2. Los dos fallos que encontró la verificación

### 2.1. Mongoose se colaba en la respuesta del alta

Al crear un libro con estado `mismatch`, la API devolvía esto dentro de `differences`:

```json
{
  "__parentArray": [{ "field": "title", "submitted": "Orgullo y prejuicio", "registry": "Pride and Prejudice" }],
  "__index": 0,
  "$__parent": { "status": "mismatch", "…": "…" },
  "$__": { "activePaths": { "…": "…" } }
}
```

Causa: `repository.create()` hacía `toRecord(created)` con el documento **hidratado** que devuelve
`model.create()`. Al hacer `{ ...difference }` sobre un subdocumento de Mongoose se copian también
sus campos internos. Las rutas de lectura (`findById`, `findPage`, `update`) usaban `.lean()` y
estaban limpias, así que solo fallaba el camino del alta.

Efecto visible: el frontend validaba la respuesta con `bookResponseEnvelopeSchema`, no encajaba y
mostraba «La respuesta del servidor no es válida»… después de haber creado el libro.

Arreglo: `toRecord(created.toObject())`, con un comentario que explica el porqué. Test nuevo en
`books.repository.integration.test.ts`: crear con `mismatch` y comprobar que las diferencias son
objetos planos (`toEqual` falla si aparece `$__`).

### 2.2. El `404` de `not_found` se trataba como error

La API responde `404` cuando el ISBN no está en ninguna fuente (contrato documentado en OpenAPI), con
el cuerpo `{ status: 'not_found', isbn13, candidates, checkedAt }`. `httpJson` solo aceptaba `2xx`,
así que lanzaba `ApiError('http_error', 404)` y la interfaz mostraba el mensaje genérico en vez del
panel de «No encontrado».

Arreglo: `HttpRequestOptions.acceptStatuses` (`readonly number[]`). `validateIsbn` pasa `[404]` y la
respuesta se valida igual con el esquema compartido. Tests en `http.test.ts` y `books.api.test.ts`.

## 3. Archivos tocados en T10

| Archivo | Para qué |
| --- | --- |
| `apps/api/src/modules/books/books.repository.ts` | `create()` devuelve objetos planos. |
| `apps/api/src/modules/books/books.repository.integration.test.ts` | Regresión de diferencias con `mismatch`. |
| `apps/web/src/lib/http.ts` | Opción `acceptStatuses` para estados con cuerpo válido. |
| `apps/web/src/lib/http.test.ts` | Test del `404` aceptado. |
| `apps/web/src/features/books/books.api.ts` | `validateIsbn` acepta el `404` de `not_found`. |
| `apps/web/src/features/books/books.api.test.ts` | Test de `not_found` y opciones esperadas. |
| `specs/004-frontend/tasks.md`, `spec.md`, `specs/README.md` | Cierre de la spec. |
| `MEMORY.md`, `docs/HANDOFF.md`, `docs/09_CHANGELOG.md`, `docs/README.md` | Relevo y diario. |

## 4. Paso a paso del recorrido manual

Entorno: Mongo en Docker (`27018`), API en `4000` sobre una base desechable
`bookvault-spec004` (para poder ver el catálogo vacío sin tocar la biblioteca del mantenedor) y Vite
en `5173`.

1. **Catálogo vacío**: esqueletos con `aria-busy`, estado vacío con «Añadir el primer libro».
2. **Alta `verified`** (9780201616224): el panel anuncia «Verificado» con el registro; se guarda y la
   ficha muestra badge, fecha y «El registro coincide».
3. **Alta `mismatch`** (9780141439518 / «Orgullo y prejuicio»): diferencias por bloques, «Mantener
   los míos», se guarda y la ficha lista enviado/registro.
4. **Alta `not_found`** (9798630000002): panel propio y aviso de que no hay ediciones alternativas.
5. **Alta sin ISBN**: el interruptor oculta el ISBN; sin motivo no deja guardar (error junto al
   grupo y foco en el primer motivo); con «Autoeditado» se guarda como `no_isbn`.
6. **Búsqueda** («austen»): una sola petición al enviar, URL `?q=austen`, contador `1–1 de 1`.
7. **Filtro** `not_found` manteniendo la búsqueda → estado «No hay libros que coincidan» con
   «Limpiar búsqueda», distinto del catálogo vacío.
8. **Orden** «Título A–Z» → `?sort=title_asc` y orden real con colación española.
9. **Paginación**: con 22 libros, `1–20 de 22`, «Siguiente» → `?page=2` con `21–22 de 22` y
   «Siguiente» deshabilitado. Al borrar el único libro de la última página, vuelve a `/`.
10. **Ficha**: `h1` enfocado, ISBN en Geist Mono, validación con diferencias en pares etiqueta/valor.
11. **Edición con ISBN duplicado** (9780201616224): `409 isbn_exists` junto al campo, datos intactos.
12. **Edición con cambio de ISBN** (9780306406157): aviso de descarte, revalidación y diferencias
    nuevas en la ficha.
13. **Quitar ISBN**: motivo «Antiguo», la ficha pasa a `no_isbn`.
14. **Borrado** con confirmación en línea, anuncio `aria-live` y vuelta al listado.
15. **`429`**: al encadenar comprobaciones, la API limita a 10/min y la interfaz muestra el mensaje
    específico con «Reintentar» sin perder el formulario.
16. **`503`**: con `PROVIDER_TIMEOUT_MS=100` simulé proveedores caídos; la interfaz explica que las
    fuentes no responden y ofrece reintentar, sin inventar un estado.
17. **Responsive**: 375 px y 1280 px sin scroll horizontal (`scrollWidth <= innerWidth`), fila
    apilada y diferencias en vertical.
18. **Red y consola**: solo `localhost:5173` y `localhost:4000`; cero peticiones a proveedores y solo
    los avisos de Vite/React DevTools en consola.
19. **MongoDB MCP**: `bookvault-spec004` con `no_isbn` (19), `not_found` (1) y `mismatch` (1); índice
    único parcial `isbn13_1` en `books` y TTL `fetchedAt_1` (`expireAfterSeconds: 2592000`) en
    `isbnLookups`.
20. **`pnpm audit`**: 9 vulnerabilidades (2 críticas, 1 alta, 6 moderadas) en `zod`, `tinypool` y
    `vitest`/`@vitest/mocker`. Es la deuda ya conocida; no hay ninguna nueva.

## 5. Conceptos técnicos que aparecieron

- **Documento hidratado vs. plano**: Mongoose envuelve los subdocumentos con metadatos para poder
  detectar cambios (`.save()`). `toObject()`/`.lean()` los convierten en objetos normales.
- **Validación en la frontera**: el frontend no «confía» en el JSON; lo pasa por Zod. Un campo extra
  (`$__`) rompe el contrato, por eso el error salió en el cliente, no en el servidor.
- **Contrato con estados no 2xx**: un `404` puede ser información de negocio («no encontrado»), no un
  fallo. Por eso la capa HTTP permite declarar qué estados traen cuerpo válido.
- **Single-flight y caché**: las comprobaciones repetidas no vuelven a consultar proveedores; el
  `429` es del rate limit de la API, no de las fuentes.
- **Índice TTL**: Mongo borra solo los documentos cuya fecha supera `expireAfterSeconds`; por eso
  `fetchedAt` es un `Date` y no un texto.

## 6. Comparación mental con Python

- `toObject()` es como `dict(modelo)` frente a un objeto ORM con estado interno: mismo dato, sin la
  maquinaria de seguimiento.
- `acceptStatuses` se parece a `requests.post(..., )` con una lista de estados «esperados»: en vez de
  `raise_for_status()`, eliges qué códigos son respuesta normal.
- El índice TTL es un `cron` que Mongo ejecuta por ti cada minuto.

## 7. Cómo verificarlo

```bash
pnpm test          # 447 tests (97 shared + 145 api + 205 web)
pnpm check         # typecheck + lint
pnpm build         # shared, api y web
pnpm audit         # deuda conocida del tooling
```

Con Mongo en Docker y la API exportando `MONGODB_URI`:

```powershell
$env:MONGODB_URI='mongodb://localhost:27018/bookvault'; pnpm --filter @bookvault/api dev
pnpm --filter @bookvault/web dev
```

## 8. Qué queda pendiente

- `pnpm audit`: actualizar `zod`, `zod-to-openapi` y `vitest` (2 críticas, 1 alta, 6 moderadas).
- Despliegue en Hetzner con backups, dominio y HTTPS (spec propia).
- e2e con Playwright del flujo completo (spec propia).
