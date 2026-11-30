# Informe — T2: contratos, comparación y puntuación

**Fecha:** 30/11/2026 · **Spec:** `002-isbn` · **Tarea:** T2

## 1. Qué problema resolvía la tarea

T1 sabía normalizar un ISBN, pero faltaba el contrato entre API y frontend, las reglas para
decidir si un registro coincide y el orden de las ediciones candidatas. Sin esta capa, cada parte
del sistema podría comparar títulos a su manera o aceptar estados que la spec no permite.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `packages/shared/src/constants/isbn.ts` | umbral, pesos, TTL, timeouts, límites y estados |
| `packages/shared/src/schemas/isbn.ts` | contratos Zod de request, response, candidato y diferencias |
| `packages/shared/src/isbn/compare.ts` | normalización, Levenshtein, autores y `verified`/`mismatch` |
| `packages/shared/src/isbn/scoring.ts` | puntuación, deduplicación, orden y tope de candidatos |
| `packages/shared/src/isbn/rules.ts` | guardado, cambio de ISBN y descarte de respuestas obsoletas |
| Tests de comparación, puntuación, reglas y esquemas | 36 tests nuevos |

## 3. Qué se hizo paso a paso y en orden

1. Escribir los tests de comparación, puntuación, reglas y esquemas antes de implementar.
2. Ejecutar `pnpm --filter @bookvault/shared test` y confirmar el rojo por módulos inexistentes.
3. Crear las constantes compartidas para no duplicar umbrales ni límites.
4. Definir los esquemas Zod, incluido el `superRefine` que exige motivo sin ISBN y prohíbe
   motivo con ISBN.
5. Implementar `normalizeText`, `titleSimilarity`, `authorsMatch` y `classifyRecord`.
6. Implementar `scoreCandidate` y `rankCandidates`.
7. Añadir `canSaveWithStatus`, `clearRegistryOnIsbnChange` e `isLookupForIsbn`.
8. Corregir un test que pedía autores por defecto sin motivo válido; el esquema tenía razón.
9. Pasar tests, typecheck, lint y build.

## 4. Conceptos técnicos que aparecieron

- **Similitud de Levenshtein**: cuenta cuántas inserciones, borrados o cambios separan dos
  textos; se normaliza a 0–1 dividiendo por la longitud máxima.
- **Normalización de texto**: minúsculas, sin acentos, sin puntuación y con espacios colapsados.
  Así “Cien años” y “cien anos.” se comparan igual.
- **Autores como conjunto de palabras**: “J. R. R. Tolkien” y “Tolkien, J. R. R.” comparten las
  mismas palabras; el orden no importa.
- **Unión discriminada en Zod**: cada respuesta tiene un `status` literal que decide qué campos
  son obligatorios.
- **Puntuación ponderada**: ISBN exacto 0,4; título 0,35; autoría 0,15; año 0,10. La editorial no
  puntúa para no inflar candidatos.
- **Regla de guardado**: `invalid_isbn` bloquea; `mismatch`, `not_found` y `no_isbn` se guardan
  con aviso.

## 5. Comparación mental con Python

- `titleSimilarity` es como `difflib.SequenceMatcher` normalizado a 0–1.
- `authorsMatch` se parece a comparar `set(texto.lower().split())` después de quitar puntuación.
- La unión discriminada de Zod recuerda a una `Union` de dataclasses con un campo `status`.
- `canSaveWithStatus` sería una función que devuelve `False` solo para `invalid_isbn`.

## 6. Cómo verificar que funciona

```bash
pnpm --filter @bookvault/shared test
pnpm --filter @bookvault/shared typecheck
pnpm --filter @bookvault/shared lint
pnpm --filter @bookvault/shared build
```

Resultado esperado: 54 tests en `shared` (5 de salud + 13 de ISBN + 36 nuevos), typecheck y lint
sin errores. En el monorepo, `pnpm test` suma 81 tests y `pnpm check` sigue en verde.

Casos concretos:

- `titleSimilarity('Cien años de soledad', 'cien anos de soledad.')` → `1`.
- `authorsMatch(['J. R. R. Tolkien'], ['Tolkien, J. R. R.'])` → `true`.
- `rankCandidates` devuelve como máximo 5 y coloca primero el ISBN exacto.
- Un request sin ISBN y sin motivo es rechazado por Zod.

## 7. Qué queda pendiente y por qué

- **T3**: validar `PROVIDER_TIMEOUT_MS`, `OPEN_LIBRARY_UA` y `GOOGLE_BOOKS_API_KEY`, y añadir el
  middleware de validación.
- **T4–T5**: proveedores Open Library y Google Books.
- **T6–T10**: caché, service, endpoint, OpenAPI y validación final.
- La integración con libros y UI se verificará en las specs 003 y 004; T2 deja los helpers puros.
