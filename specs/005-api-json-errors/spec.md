# Spec 005 — Cuerpo JSON mal formado en la API

Estado: implementada

Aprobada el 01/12/2026 por el mantenedor al pedir corregir el hallazgo abierto; implementada y
validada el mismo día.

## Contexto y objetivo

La API valida el cuerpo con Zod, pero el parser de Express rechaza el JSON mal formado **antes**
de llegar a los controladores. Ese error se escapa al handler global como un `SyntaxError` de
`body-parser` y hoy se traduce a `500 internal_error`, como si fuera un fallo del servidor.

El objetivo es que un cuerpo que no es JSON válido devuelva `400`, con un código estable y un
mensaje en español, sin exponer el mensaje interno del parser ni detalles de Express.

## Usuarios / actores

- **Cliente de la API**: recibe un error claro y puede corregir la petición.
- **Mantenedor**: obtiene un contrato de error coherente con el resto de `400`.
- **Interfaz web**: no envía JSON mal formado, pero si lo hiciera recibe un `400` tratable.

## Requisitos funcionales (EARS)

- RF-1: SI el cuerpo de una petición con `Content-Type: application/json` no es JSON válido,
  ENTONCES la API responde `400` con `{ error: { code: 'invalid_json', message } }`.
- RF-2: EL SISTEMA no incluye en la respuesta el mensaje del parser, la posición del error, rutas
  internas ni trazas.
- RF-3: EL SISTEMA mantiene el `413 payload_too_large` y el resto de errores con su tratamiento
  actual.
- RF-4: EL SISTEMA documenta `invalid_json` en OpenAPI para las rutas que aceptan cuerpo
  (`POST /api/books`, `PATCH /api/books/{id}` y `POST /api/isbn/validate`).
- RF-5: EL SISTEMA cubre el caso con un test unitario del mapeo y un test HTTP de integración.

## Requisitos no funcionales

- **Seguridad**: el mensaje visible es genérico; el error interno no se registra con el cuerpo
  completo ni se devuelve al cliente.
- **Contrato**: el código de error es estable y está documentado en OpenAPI.
- **Compatibilidad**: no cambia ningún caso de éxito ni los códigos existentes.

## Fuera de alcance

- Cambiar el límite de 100 kb o el parser de Express.
- Aceptar otros `Content-Type` o modos de parseo.
- Cambios en el frontend.
- Cualquier otro error de `body-parser` distinto de `entity.parse.failed`.

## Casos límite

- Cuerpo vacío con `Content-Type: application/json`: se trata como JSON inválido (`400`).
- Cuerpo demasiado grande: sigue siendo `413`, antes de intentar parsear.
- JSON válido que no cumple el contrato: sigue siendo `400 validation_error` con `issues`.
- Petición sin cuerpo en un endpoint que no lo requiere: no se ve afectada.

## Nota de seguridad

- **A03/A04**: el parser sigue siendo la frontera; no se confía en el contenido. El nuevo mapeo
  evita filtrar `error.message` y no cambia los límites.
- **A09**: no se registran cuerpos completos ni el mensaje del parser.

## Criterios de finalización

- Test unitario y test HTTP en verde.
- OpenAPI actualizado con `invalid_json` en las tres rutas con cuerpo.
- `pnpm --filter @bookvault/api test` y `pnpm check` en verde.
- `MEMORY.md`, `HANDOFF.md` y changelog actualizados; cambios sin commitear.

## Dudas abiertas

Ninguna.
