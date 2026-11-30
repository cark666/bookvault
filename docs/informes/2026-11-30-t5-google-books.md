# Informe — T5: proveedor Google Books

**Fecha:** 30/11/2026 · **Spec:** `002-isbn` · **Tarea:** T5

## 1. Qué problema resolvía la tarea

Open Library es la fuente principal, pero puede no tener un ISBN o fallar. Google Books es el
respaldo y, además, devuelve varias ediciones. Había que consultarlo sin autoseleccionar la
primera y con un límite de resultados.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `apps/api/src/modules/isbn/providers/google-books.ts` | consulta fija, clave opcional, parseo y mapeo de ediciones |
| `apps/api/src/modules/isbn/providers/google-books.test.ts` | 8 tests de URL, clave, varias ediciones, candidatos puntuados, vacío y errores |

## 3. Qué se hizo paso a paso y en orden

1. Escribir los tests con un `fetch` inyectado y fixtures de Google Books.
2. Ejecutar `pnpm --filter @bookvault/api test` y confirmar el rojo.
3. Implementar la URL con `maxResults=10` y la clave opcional.
4. Validar la respuesta con Zod y mapear cada `volumeInfo` a `ProviderRecord`.
5. Descartar portadas `http`, items sin título y registros sin `volumeInfo`.
6. Pasar tests, typecheck, lint y build.

## 4. Conceptos técnicos que aparecieron

- **Respaldo**: Google Books solo se consulta si Open Library no tiene el ISBN o falla.
- **`maxResults`**: límite de resultados para no traer una lista enorme.
- **Clave de API opcional**: se añade a la URL solo si existe; nunca va al navegador.
- **Varias ediciones**: el proveedor devuelve todos los registros; el service decide cuáles
  puntuar y mostrar.
- **Deduplicación y puntuación**: viven en `@bookvault/shared` (`rankCandidates`), no en el
  proveedor, porque necesitan el título y la autoría del formulario.
- **Portada `https`**: las URLs `http` de Google se descartan.

## 5. Comparación mental con Python

- `createGoogleBooksProvider` se parece a una clase con un método `lookup(isbn)` que devuelve una
  lista de diccionarios.
- Zod hace el papel de un `pydantic.BaseModel` que valida la respuesta externa.
- La clave en la URL sería como un parámetro de `requests.get(url, params={'key': ...})`, pero
  aquí se construye la URL fija a mano.

## 6. Cómo verificar que funciona

```bash
pnpm --filter @bookvault/api test
pnpm --filter @bookvault/api typecheck
pnpm --filter @bookvault/api lint
pnpm --filter @bookvault/api build
```

Resultado esperado: 53 tests de API y 107 en el monorepo. Casos concretos:

- Sin clave, la URL termina en `&maxResults=10`.
- Con clave, aparece `&key=...`.
- Dos ediciones producen dos registros, `rankCandidates` los puntúa y ninguno se selecciona
  automáticamente.
- Un `429`, un `503`, un timeout o un JSON ilegible producen `ProviderError`.
- Una portada `http` queda como `undefined`.

## 7. Qué queda pendiente y por qué

- **T6**: modelo y repository de la caché `isbnLookups` con índice único y TTL.
- **T7**: service que elige entre proveedores, puntúa y cachea.
- **T8–T10**: endpoint, OpenAPI y validación final.
- La prueba con la API real de Google Books se hará en T10; aquí todo usa fixtures.
