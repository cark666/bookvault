# Informe — T6: caché `isbnLookups`

**Fecha:** 30/11/2026 · **Spec:** `002-isbn` · **Tarea:** T6

## 1. Qué problema resolvía la tarea

Consultar Open Library y Google Books en cada envío gastaría cuota y haría lento el formulario.
La spec pide una caché de 30 días por ISBN. Había que crear la colección, los índices y un
repository que no dejara pasar entradas vencidas.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `apps/api/src/modules/isbn/isbn.model.ts` | esquema Mongoose, índice único y TTL de 30 días |
| `apps/api/src/modules/isbn/isbn.repository.ts` | `findFresh`, `save` con upsert y comprobación de edad |
| `apps/api/src/modules/isbn/isbn.repository.integration.test.ts` | 5 tests con `mongodb-memory-server` |

## 3. Qué se hizo paso a paso y en orden

1. Consultar Context7 para confirmar la sintaxis de índices únicos y TTL en Mongoose 8.
2. Escribir los tests de integración con una conexión propia y un modelo de prueba.
3. Ejecutar `pnpm --filter @bookvault/api test` y confirmar el rojo.
4. Crear el modelo `isbnLookups` con subesquema de registros y `rawPayload` como texto.
5. Declarar el índice único de `isbn13` y el TTL de `fetchedAt`.
6. Implementar el repository con `updateOne` + `upsert` y la comprobación de edad.
7. Corregir un tipo del test (`records[0]` podía ser `undefined`) y pasar typecheck.
8. Verificar tests, typecheck, lint y build.

## 4. Conceptos técnicos que aparecieron

- **Índice único**: impide dos documentos con el mismo `isbn13`; el upsert aprovecha esa clave.
- **Índice TTL**: Mongo borra documentos cuando `fetchedAt` supera `expireAfterSeconds`.
- **Borrado asíncrono**: el monitor TTL no es inmediato; el repository comprueba la edad para no
  servir una entrada vencida.
- **Upsert**: si el ISBN existe se actualiza; si no, se inserta.
- **`lean()`**: devuelve objetos planos en vez de documentos Mongoose; más ligero para leer.
- **Subesquema `_id: false`**: los registros del proveedor no necesitan su propio identificador.

## 5. Comparación mental con Python

- El modelo Mongoose se parece a un `BaseModel` de Pydantic con metadatos de Mongo.
- El upsert equivale a `collection.update_one({'isbn13': ...}, {'$set': ...}, upsert=True)`.
- El índice TTL es una regla del servidor Mongo, no código que se ejecute en cada lectura.
- `findFresh` sería una consulta más una comprobación de fecha en Python.

## 6. Cómo verificar que funciona

```bash
pnpm --filter @bookvault/api test
pnpm --filter @bookvault/api typecheck
pnpm --filter @bookvault/api lint
pnpm --filter @bookvault/api build
```

Resultado esperado: 58 tests de API y 112 en el monorepo. Casos concretos:

- Guardar y leer una entrada fresca devuelve los mismos registros.
- Una entrada de más de 30 días se ignora aunque el monitor TTL no la haya borrado.
- Guardar dos veces el mismo ISBN deja un solo documento.
- `collection.indexes()` muestra `isbn13` único y `fetchedAt` con `expireAfterSeconds`.

## 7. Qué queda pendiente y por qué

- **T7**: service que use caché, proveedores, comparación, puntuación y single-flight.
- **T8–T10**: endpoint, OpenAPI y validación final.
- La verificación contra el Mongo real de Docker y el MCP de MongoDB se hará en T10.
