# Informe — Spec 005: JSON mal formado devuelve 400

**Fecha:** 01/12/2026 · **Spec:** 005-api-json-errors · **Estado:** implementada

## 1. Qué problema resolvía

Un cuerpo con `Content-Type: application/json` que no era JSON válido devolvía `500
internal_error`. La API parecía rota, cuando el fallo era de la petición. Zod no llegaba a
ejecutarse porque `express.json()` falla antes.

## 2. Evidencia y causa raíz

Reproducción:

```bash
curl.exe -i -X POST http://localhost:4000/api/books \
  -H "Content-Type: application/json" \
  --data-binary '{ "title": '
```

Antes: `HTTP 500` con `internal_error`.

El error real que llega al handler global es:

```json
{
  "status": 400,
  "statusCode": 400,
  "type": "entity.parse.failed",
  "name": "SyntaxError"
}
```

El handler solo reconocía `AppError` y `413`. Todo lo demás caía al fallback `500`.

## 3. Archivos tocados

| Archivo | Cambio |
| --- | --- |
| `apps/api/src/shared/errors.ts` | Nuevo `isJsonParseError` y rama `400 invalid_json`. |
| `apps/api/src/shared/errors.test.ts` | Test unitario del mapeo y de un 400 ajeno. |
| `apps/api/src/security.test.ts` | Test HTTP con JSON roto y comprobación de no filtrar detalles. |
| `apps/api/src/docs/openapi.ts` | Ejemplos `invalidJson` en las tres rutas con cuerpo. |
| `specs/005-api-json-errors/` | Spec, plan y tareas de la corrección. |
| Documentación PBL | HANDOFF, ROADMAP, changelog, decisiones, errores y este informe. |

## 4. Cómo funciona la solución

```ts
function isJsonParseError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { type?: unknown };
  return candidate.type === 'entity.parse.failed' && httpStatusOf(error) === 400;
}
```

```ts
if (isJsonParseError(error)) {
  return {
    statusCode: 400,
    body: {
      error: {
        code: 'invalid_json',
        message: 'El cuerpo de la petición no es un JSON válido',
      },
    },
  };
}
```

Se comprueba el `type` además del estado para no convertir en `invalid_json` cualquier error futuro
con estado 400. El mensaje del parser no se copia nunca a la respuesta.

## 5. Conceptos

- **Middleware**: función que se ejecuta antes de la ruta; `express.json()` es uno de ellos.
- **`body-parser`**: librería interna de Express que convierte el texto del cuerpo en objeto.
- **`type: 'entity.parse.failed'`**: etiqueta que pone el parser cuando el JSON no es válido.
- **Fallback**: rama final que se usa cuando ninguna condición anterior coincide; aquí era el 500.
- **Contrato de error**: forma estable `{ error: { code, message, details? } }`.

## 6. Verificación

```bash
pnpm --filter @bookvault/api test   # 144 tests
pnpm check
pnpm build
```

Comprobación manual:

```bash
curl.exe -s -w "\nHTTP %{http_code}" -X POST http://localhost:4000/api/books \
  -H "Content-Type: application/json" --data-binary '{ "title": '
```

Resultado:

```json
{"error":{"code":"invalid_json","message":"El cuerpo de la petición no es un JSON válido"}}
HTTP 400
```

`/openapi.json` muestra `invalidJson` en `POST /api/books`, `PATCH /api/books/{id}` y
`POST /api/isbn/validate`.

## 7. Pendiente

- T10 de la spec 004.
- Deuda de `pnpm audit` (`zod`, `zod-to-openapi`, `vitest`).
