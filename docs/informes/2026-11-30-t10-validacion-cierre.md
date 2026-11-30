# Informe — T10: validación manual y cierre de la spec 002

**Fecha:** 30/11/2026 · **Spec:** `specs/002-isbn` · **Tarea:** T10 · **Estado:** hecha

## Objetivo

Cerrar el módulo ISBN con una demostración real de los cinco estados, una caída simulada de
proveedores, la comprobación de la caché y sus índices con MongoDB MCP y la actualización de toda
la documentación.

## Demo manual

API arrancada con `node --env-file=apps/api/.env apps/api/dist/main.js` y MongoDB en Docker
(`bookvault-mongo`, 27018).

| Caso | Entrada | Resultado |
| --- | --- | --- |
| `verified` | ISBN `9780141439518`, *Pride and Prejudice*, Jane Austen | 200, sin diferencias |
| `mismatch` | mismo ISBN con título, autoría, año y editorial distintos | 200 con cuatro diferencias |
| `not_found` | ISBN válido `9784242424244` sin registro | 404 con candidatos vacíos |
| `invalid_isbn` | `9780306406158` (checksum alterado) | 400 `invalid_isbn` |
| `no_isbn` | sin ISBN y `noIsbnReason: "old"` | 200 `no_isbn`, `isSelfPublished: true` |
| proveedores caídos | proxy inválido con `--use-env-proxy` | 503 `providers_unavailable` |

El caso `mismatch` se resolvió con la caché vigente: no volvió a llamar a los proveedores y
recalculó el estado con el formulario nuevo. El `503` no se guardó en caché.

Detalle del `mismatch`:

- Título: «Un titulo que no coincide» frente a «Pride and Prejudice».
- Autoría: «Autor Equivocado» frente a «Jane Austen».
- Año: 1999 frente a 2003.
- Editorial: «Otra Editorial» frente a «Penguin Books».

## MongoDB MCP

Conexión de solo lectura a `mongodb://localhost:27018/bookvault`.

- Colección `isbnLookups` con 4 documentos de la demo.
- Documento de `9780141439518` con `source: "open_library"`, un registro y `fetchedAt` UTC.
- Documento de `9784242424244` (not_found) con `records: []`.
- El ISBN del `503` (`9789876543217`) no aparece: no se cachean fallos.
- Índices confirmados con `$indexStats`:
  - `isbn13_1`: único.
  - `fetchedAt_1`: TTL con `expireAfterSeconds: 2592000` (30 días).

## Verificación automatizada

| Comando | Resultado |
| --- | --- |
| `pnpm test` | 135 tests en verde (54 shared + 81 api) |
| `pnpm check` | typecheck + lint en verde |
| `pnpm build` | shared y api compilan |
| `pnpm audit` | ⚠️ deuda de seguridad, ver abajo |

## Deuda de seguridad

`pnpm audit --prod` detecta una vulnerabilidad **alta** en `zod` (<4.6.6). `pnpm audit` completo
añade dos **críticas** de desarrollo en `vitest`/`tinypool` y varias moderadas de Vitest.

Corregirlo exige un salto mayor:

- `zod` 4.6.6 o superior.
- `@asteasolutions/zod-to-openapi` 9 (peer `zod ^4`).
- `vitest` 5 para actualizar `tinypool`.

Es un cambio de dependencias fuera del alcance de la spec 002 y debe abordarse en una spec de
mantenimiento antes del despliegue. Mientras tanto, la exposición de `zod` se reduce con los
límites actuales de entrada (body de 100 kb, títulos de 300 caracteres y máximo 20 autores).

## Cierre

- `specs/002-isbn/spec.md`: estado **implementada**.
- `specs/002-isbn/tasks.md`: T10 y toda la validación marcadas.
- `specs/README.md`, `docs/ROADMAP.md`, `docs/SPEC.md`, `docs/README.md`, `MEMORY.md` y
  `HANDOFF.md` actualizados.
- Siguiente: spec 003, CRUD de libros con validación y OpenAPI.
- Chrome DevTools no aplica: esta spec no tiene interfaz.
