# Informe — T4: proveedor Open Library

**Fecha:** 30/11/2026 · **Spec:** `002-isbn` · **Tarea:** T4

## 1. Qué problema resolvía la tarea

T1–T3 dejaron el ISBN normalizado, los contratos y el entorno. Faltaba la primera fuente real:
una interfaz común de proveedor, un cliente HTTP con timeout y el parseo de Open Library. Sin
esto no se puede comparar ningún registro ni decidir entre `verified`, `mismatch` y `503`.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `apps/api/src/modules/isbn/providers/provider.ts` | tipos comunes, interfaz `IsbnProvider` y `ProviderError` |
| `apps/api/src/modules/isbn/providers/http.ts` | GET JSON con timeout, `redirect: 'error'` y errores clasificados |
| `apps/api/src/modules/isbn/providers/open-library.ts` | consulta fija a Open Library y mapeo del registro |
| `...providers/http.test.ts` | 6 tests de éxito, timeout, red, 5xx/429, JSON y URL no filtrada |
| `...providers/open-library.test.ts` | 7 tests de URL, cabecera, mapeo, vacío y portada `http` |

## 3. Qué se hizo paso a paso y en orden

1. Escribir los tests de `fetchJson` y de Open Library con `fetch` inyectado.
2. Ejecutar `pnpm --filter @bookvault/api test` y confirmar el rojo por módulos inexistentes.
3. Definir `ProviderRecord`, `ProviderResult` y `ProviderError`.
4. Implementar `fetchJson` con `AbortSignal.timeout` y `redirect: 'error'`.
5. Implementar Open Library con validación Zod de la respuesta y mapeo a `ProviderRecord`.
6. Pasar tests, typecheck, lint y build.

## 4. Conceptos técnicos que aparecieron

- **Interfaz de proveedor**: contrato que Open Library y Google Books cumplirán; el service no
  sabrá cómo se obtiene el JSON.
- **Timeout con `AbortSignal.timeout`**: aborta la petición al superar el límite configurado.
- **`redirect: 'error'`**: evita que una URL fija termine redirigiendo a otro host (SSRF).
- **Error clasificado**: `timeout`, `network`, `http` o `parse`; el service decide si prueba el
  siguiente proveedor o devuelve `503`.
- **Parseo con Zod**: el JSON externo no se confía; solo se leen los campos necesarios.
- **Portada `https`**: una URL `http` se descarta; nunca se guarda una URL insegura.

## 5. Comparación mental con Python

- `fetchJson` se parece a `requests.get(url, timeout=3, allow_redirects=False)` con un `try`
  que traduce excepciones.
- `ProviderError` sería una excepción propia con un `reason` enumerado.
- El parseo con Zod recuerda a un `pydantic.BaseModel` que valida la respuesta antes de usarla.

## 6. Cómo verificar que funciona

```bash
pnpm --filter @bookvault/api test
pnpm --filter @bookvault/api typecheck
pnpm --filter @bookvault/api lint
pnpm --filter @bookvault/api build
```

Resultado esperado: 45 tests de API y 99 en el monorepo. Casos concretos:

- La URL solicitada es
  `https://openlibrary.org/api/books?bibkeys=ISBN:9780306406157&format=json&jscmd=data`.
- La cabecera `User-Agent` usa `OPEN_LIBRARY_UA`.
- Un 503 o un 429 producen `ProviderError` con `reason: 'http'`.
- Un timeout produce `reason: 'timeout'` y no filtra la URL.

## 7. Qué queda pendiente y por qué

- **T5**: Google Books como respaldo y candidatos puntuados.
- **T6–T10**: caché, service, endpoint, OpenAPI y validación final.
- Los tests usan `fetch` inyectado; la prueba contra Open Library real se hará en T10.
