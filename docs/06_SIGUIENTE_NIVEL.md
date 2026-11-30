# 06 — Siguiente nivel

Ideas para cuando la base esté cerrada (T2, T7 y T10). Ninguna está aprobada: son propuestas.

## Corto plazo (spec 001)

- **T7**: `main.ts` con arranque *fail-fast*, cierre ordenado con `SIGTERM` y una prueba de
  integración con `mongodb-memory-server`.
- **T10**: verificación completa, README de arranque y spec a `implementada`.
- Verificación con el MCP de MongoDB: documento de prueba, índice y volumen.

## Medio plazo (specs 002 y 003)

- **Módulo ISBN**: checksum ISBN-10/ISBN-13, normalización a `isbn13`, proveedores con timeout,
  caché `isbnLookups` de 30 días y puntuación de candidatos.
- **CRUD de libros** con los estados `verified`, `mismatch`, `not_found`, `no_isbn` y
  `invalid_isbn`; revalidación al cambiar el ISBN.
- **OpenAPI** de cada ruta con `400`, `404`, `409`, `429` y `503`.

## Largo plazo (interfaz y despliegue)

- Shell monocromo, listado, detalle y formulario con react-hook-form.
- Estados de carga (skeleton), vacío y error en cada pantalla.
- e2e con Playwright y verificación en Chrome DevTools a 375 px y 1280 px.
- **Despliegue en Hetzner**: VPS con Caddy, `trust proxy` para el rate limit, backups con
  `mongodump` y HTTPS.

## Calidad

- CI que ejecute `pnpm test` y `pnpm check` en cada push (cuando exista Git).
- Cobertura mínima en checksum y puntuación.
- Dependencias: `pnpm audit` sin vulnerabilidades altas antes de entregar.

## Observabilidad

- Métricas básicas (latencia de `/health`, tasa de 5xx).
- Alertas de caída y de espacio en disco del volumen de Mongo.

## Deuda consciente

- No hay autenticación: es una decisión de producto, no un olvido.
- No hay UI todavía: la spec 001 la excluye a propósito.
- Los tests de integración con Mongo real llegarán con T7.
