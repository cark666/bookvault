# MEMORY.md — BookVault

Memoria entre sesiones (~50 líneas): estado, decisiones y errores a evitar.

## Estado actual

- v0.1: base técnica implementada (spec 001); sin funcionalidad de libros ni repositorio git.
- Spec 002 (`002-isbn`) y plan aprobados; **T1–T8 hechas** (checksum, normalización, contratos,
  comparación, puntuación, entorno, middleware, proveedores, caché `isbnLookups`, service de
  validación con single-flight y endpoint `POST /api/isbn/validate`) con 134 tests en verde.
  Siguiente: T9 (OpenAPI).
- Alcance: CRUD de libros con búsqueda y validación por ISBN, un solo usuario; sin auth ni
  estadísticas en la v1.
- Gobernanza: `docs/constitution.md` (6 principios), proceso SDD en `AGENTS.md`, plantillas en
  `docs/templates/` e índice en `specs/README.md`.
- Comando `/feature` (`.opencode/commands/feature.md`): pide plan de una funcionalidad nueva
  sin tocar archivos hasta que se apruebe.

## Decisiones (y por qué)

- MongoDB + Express + React + TypeScript: stack pedido; Mongo tolera fichas de libro irregulares.
- Sin login ni `ownerId`: se pidió "lo más simple posible"; una única biblioteca.
- ISBN contra Open Library (principal) y Google Books (respaldo): no existe base oficial gratuita.
- Checksum local obligatorio; el resto es mejor esfuerzo y solo bloquea si el checksum falla.
- Sin ISBN → `isSelfPublished` + `noIsbnReason` elegido por el usuario; no se deduce el motivo.
- Las discrepancias se guardan con aviso: bloquear frustra con ediciones raras o antiguas.
- pnpm workspaces y TypeScript estricto: pedido; un solo lockfile y sin `any`.
- Swagger generado desde Zod: un único origen de verdad para contratos y documentación.
- Caché `isbnLookups` con TTL de 30 días: evita límites de las APIs y llamadas repetidas.
- Single-flight por `isbn13` con relectura de caché dentro del vuelo: si dos peticiones coinciden,
  solo hay una consulta a proveedores y una escritura.
- `not_found` responde `404` con el cuerpo del estado y sus candidatos; el resto de errores usan
  el sobre `{ error }`. El rate limit del endpoint es 10/min, más estricto que el global.
- MCPs: Context7 (docs), Chrome DevTools (UI), MongoDB (datos e índices). Supabase descartado.
- Diseño tipo ElevenLabs: monocromo light-only, Geist self-hosted, Lucide y portadas a color
  como único color; home = biblioteca. Valores en `DESIGN.md`, halo solo en su cabecera.
- Constitución de 6 principios: el proceso (no el código) es la fuente de verdad y ningún paso
  avanza con tests en rojo.
- SDD con puerta por fase: el requisito se escribe antes de codificar; evita alcance inventado.
- Plantillas en `docs/templates/` y una carpeta por spec (`specs/NNN-nombre/`); la plantilla
  suelta `specs/spec.md` se retiró.
- Git aparcado hasta que haya código: sin repositorio por ahora; `AGENTS.md` aplica al iniciar.
- Salud: caída o lentitud dan `503 degraded`; Mongo en Docker con volumen; paridad sin CI.
- Mongo del proyecto en **27018**: el servicio Windows `MongoDB 9.0` ocupa 27017 y arranca solo.

## Aprendizajes y errores a evitar

- Consultar Context7 antes de estrenar una API de librería: faltó `extendZodWithOpenApi`
  con `zod-to-openapi` y costó un ciclo de tests en rojo.
- Un junction colgante en `LocalAppData\Docker` puede romper el instalador de Docker Desktop
  con exit 1 y un log vacío; revisar `LinkType`/`Target` antes de reinstalar.

## Próximos pasos

1. Seguir `specs/002-isbn/tasks.md`: T9 (OpenAPI), luego T10 (validación y cierre).
2. Completar el módulo ISBN: OpenAPI y validación final (T9–T10).
3. CRUD de `books` con validación y OpenAPI.
4. Frontend: tokens, shell, listado, detalle y formulario con buscador por ISBN.
5. Pulido, e2e con Playwright y despliegue en Hetzner (spec propia).
