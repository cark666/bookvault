# Plan 005 — Cuerpo JSON mal formado

Spec: [spec.md](./spec.md) · Estado: aprobada el 01/12/2026

## Alcance

Traducir el error `entity.parse.failed` de `body-parser` a un `400 invalid_json`, cubrirlo con tests
y documentarlo en OpenAPI. Sin cambios en `packages/shared`, frontend ni Mongo.

## Hallazgo reproducido

```http
POST /api/books
Content-Type: application/json

{ "title": 
```

Respuesta actual: `500 { error: { code: 'internal_error' } }`.

El error que llega al handler global es:

```json
{ "status": 400, "statusCode": 400, "type": "entity.parse.failed", "name": "SyntaxError" }
```

## Causa raíz

`toErrorResponse` solo reconoce `AppError` y el `413`; cualquier otro error cae al `500`. El parser
de JSON lanza antes del controlador, así que Zod nunca llega a ejecutarse.

## Cambios

| Archivo | Responsabilidad |
| --- | --- |
| `apps/api/src/shared/errors.ts` | Detectar `entity.parse.failed` con estado 400 y devolver `invalid_json`. |
| `apps/api/src/shared/errors.test.ts` | Test unitario del nuevo mapeo. |
| `apps/api/src/security.test.ts` | Test HTTP con JSON roto: 400, código y mensaje sin filtrar. |
| `apps/api/src/docs/openapi.ts` | Ejemplo `invalidJson` en los `400` de las rutas con cuerpo. |
| `specs/README.md`, `MEMORY.md`, `HANDOFF.md`, docs PBL | Estado y cierre. |

## Lógica

```ts
function isJsonParseError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { type?: unknown; status?: unknown; statusCode?: unknown };
  return candidate.type === 'entity.parse.failed' && (candidate.status === 400 || candidate.statusCode === 400);
}
```

`toErrorResponse` la consulta antes del fallback y devuelve:

```json
{
  "error": {
    "code": "invalid_json",
    "message": "El cuerpo de la petición no es un JSON válido"
  }
}
```

## Decisiones y alternativas descartadas

| Decisión | Por qué | Alternativa descartada |
| --- | --- | --- |
| Código `invalid_json` | Distingue el fallo de sintaxis del `validation_error` de Zod | Reutilizar `validation_error`: confunde sintaxis con contrato |
| Comprobar `type === 'entity.parse.failed'` | Evita convertir en `invalid_json` cualquier error ajeno con estado 400 | Mirar solo `status`: demasiado amplio |
| Mensaje genérico | No filtra la posición ni el mensaje del parser | Devolver `error.message`: revela detalles internos |
| Un único mapeo en `toErrorResponse` | Todas las rutas comparten el handler | Middleware especial por ruta: duplicación |

## Estrategia de tests

- Unitario: `SyntaxError` con `type/status` de body-parser → 400 `invalid_json`; un `Error` normal
  sigue siendo 500.
- HTTP: `POST /api/books` con `{ "title": ` → 400 `invalid_json`, sin `body-parser` ni posiciones.
- Regresión: 413, 429, `AppError` y `validation_error` conservan su comportamiento.

## Riesgos

- El `type` de `body-parser` es un detalle de implementación; se fija con un test para detectar
  cambios al actualizar Express.
- No se toca el límite de tamaño ni el orden de los middlewares.
