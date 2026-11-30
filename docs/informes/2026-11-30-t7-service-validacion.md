# Informe — T7: service de validación ISBN

**Fecha:** 30/11/2026 · **Spec:** `specs/002-isbn` · **Tarea:** T7 · **Estado:** hecha

## Objetivo

Orquestar la validación de un ISBN con este orden: caché `isbnLookups` vigente, Open Library como
fuente principal y Google Books como respaldo. El service debía devolver los estados del contrato
(`verified`, `mismatch`, `not_found`, `no_isbn`), distinguir un ISBN inválido y una caída total de
proveedores (`503`), recortar los candidatos a cinco y evitar consultas duplicadas simultáneas.

## Qué se construyó

`apps/api/src/modules/isbn/isbn.service.ts` expone `createIsbnValidationService` con las
dependencias inyectadas (`cache`, `openLibrary`, `googleBooks`, `now`). El resultado es una unión
tipada:

- `IsbnValidateResponse` para `verified`, `mismatch`, `not_found` y `no_isbn`.
- `{ status: 'invalid_isbn' }` para checksum o formato incorrectos, sin consultar ni cachear.
- `{ status: 'providers_unavailable' }` cuando ningún proveedor completó la consulta.

Flujo:

1. Sin ISBN: exige `noIsbnReason` (defensa extra; Zod ya lo valida en el endpoint) y devuelve
   `no_isbn` con `isSelfPublished: true`.
2. Normaliza con `normalizeIsbn`; si falla, `invalid_isbn` sin tocar caché ni red.
3. Busca una entrada fresca en `isbnLookups`. Si existe, recalcula el estado con el título y la
   autoría actuales y no llama a proveedores.
4. Si no hay caché, entra en el single-flight por `isbn13`, revalida la caché dentro del vuelo y,
   solo si sigue vacía, consulta proveedores.
5. Open Library se consulta siempre primero. Google Books solo si Open Library falla o no devuelve
   un registro con el ISBN exacto.
6. Si ningún proveedor responde, lanza un error interno que se traduce a
   `providers_unavailable`; no se escribe caché.
7. Con al menos un proveedor disponible, elige el registro exacto, clasifica con
   `classifyRecord`, puntúa y deduplica candidatos con `rankCandidates` y guarda la entrada con
   `fetchedAt` en UTC.

## Decisiones

- **Single-flight con relectura de caché.** El mapa de vuelos en memoria evita duplicar llamadas a
  proveedores. La relectura dentro del vuelo cubre el caso de una segunda petición que comprobó la
  caché justo antes de que la primera guardara el resultado: reutiliza la entrada y no vuelve a
  consultar.
- **Los candidatos excluyen el registro exacto.** Ese registro ya va en `registryTitle` y
  `registryAuthors`; repetirlo como candidato solo añade ruido. Las demás ediciones sí se puntúan.
- **Solo se capturan `ProviderError`.** Un fallo inesperado (programación, por ejemplo) no se
  disfraza de proveedor caído: se propaga y acaba en el handler global.
- **La caché guarda registros y JSON crudo, no el estado.** El estado depende del formulario actual
  y se recalcula en cada lectura (RF-21).
- **Sin red en tests.** Los 13 tests usan proveedores y caché falsos; ninguno toca Open Library ni
  Google Books.

## Tests (13)

`apps/api/src/modules/isbn/isbn.service.test.ts`:

1. `no_isbn` con motivo válido y sin consultar proveedores.
2. Rechazo de `no_isbn` sin motivo.
3. `invalid_isbn` sin consultar ni guardar.
4. Caché vigente con `verified` y sin proveedores.
5. Caché vigente que recalcula `mismatch` con el título actual.
6. Caché vencida: consulta y guarda.
7. Open Library con registro exacto: no llama a Google Books.
8. Open Library sin registro exacto y Google Books con registro exacto.
9. Open Library caída y Google Books sin registro: `not_found`.
10. Resultado mixto (un proveedor responde, el otro falla): `not_found`.
11. Ambos proveedores caídos: `providers_unavailable` y sin caché.
12. Límite de cinco candidatos ordenados por puntuación.
13. Single-flight: dos peticiones simultáneas comparten una sola consulta y una sola escritura.

## Verificación

| Comando | Resultado |
| --- | --- |
| `pnpm --filter @bookvault/api test` | 71 tests en verde |
| `pnpm test` | 125 tests en verde (54 shared + 71 api) |
| `pnpm check` | typecheck + lint en verde |
| `pnpm --filter @bookvault/api build` | compila sin errores |
| `pnpm exec prettier --check` | verde tras `--write` |

## Seguridad aplicada

- El ISBN se valida localmente antes de cualquier consulta; uno inválido no genera tráfico ni caché.
- Los errores de proveedor no incluyen URL, clave ni cuerpo de respuesta.
- La clave de Google Books no entra en el service: la usa el proveedor al construir su URL.
- `rawPayload` es un string serializado, sin `Mixed` ni `any`; se guarda solo en la caché.
- Los candidatos se limitan a cinco y las portadas ya vienen filtradas a `https` por el proveedor.

## Pendiente

- T8: endpoint `POST /api/isbn/validate`, rate limit específico, inyección del service en
  `createApp` y construcción en `main.ts`.
- T9: documentación OpenAPI del contrato.
- T10: validación con proveedores reales, MongoDB MCP y cierre de la spec.
