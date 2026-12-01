# ROADMAP — fases y estado

Última actualización: 01/12/2026

| Fase | Contenido | Estado | Requisitos |
| --- | --- | --- | --- |
| F0 | Gobernanza: constitución, plantillas y proceso SDD | ✅ hecho | — |
| F1 | Base ejecutable: monorepo, salud, contratos, seguridad | ✅ hecho (30/11/2026) | RF-01…RF-06 |
| F2 | Módulo ISBN: checksum, normalización, proveedores y caché | ✅ implementada (30/11/2026), T1–T10 | RF-11, RF-12 |
| F3 | CRUD de libros con validación y OpenAPI | ✅ implementada (30/11/2026) | RF-10 |
| F4 | Frontend: tokens, shell, listado, detalle y formulario | ✅ implementada (01/12/2026), T1–T10 | RF-13 |
| F5 | Descubrimiento: búsqueda externa y alta directa | ✅ implementada (01/12/2026), T1–T10 | RF-14 |
| F6 | Despliegue en Hetzner, backups y e2e | ⬜ pendiente | — |

## F1 en detalle

| Tarea | Estado |
| --- | --- |
| T1 Monorepo raíz | ✅ |
| T2 Mongo en Docker con volumen | ✅ persistencia verificada |
| T3 Contratos compartidos | ✅ |
| T4 Entorno validado | ✅ |
| T5 Conexión, logger y errores | ✅ |
| T6 Salud y app inyectable | ✅ |
| T7 Arranque y cierre ordenado | ✅ |
| T8 OpenAPI de `/health` | ✅ |
| T9 Cabeceras, CORS y límites | ✅ |
| T10 Cierre y verificación | ✅ |

Detalle vivo en [`../specs/001-base/tasks.md`](../specs/001-base/tasks.md).

## F2 en detalle

| Paso | Estado |
| --- | --- |
| Spec `002-isbn` | ✅ implementada |
| Plan y tareas | ✅ aprobados |
| Implementación y validación | ✅ T1–T10; 135 tests; demo real y MongoDB MCP el 30/11/2026 |

Spec: [`../specs/002-isbn/spec.md`](../specs/002-isbn/spec.md).

**Deuda de seguridad:** `pnpm audit` sigue marcando `zod` (alta) y `vitest`/`tinypool` (críticas de
desarrollo). El salto a `zod` 4 + `zod-to-openapi` 9 + `vitest` 5 se hará en una spec de
mantenimiento.

## F3 en detalle

| Paso | Estado |
| --- | --- |
| Clarificación de la spec `003-books` | ✅ 30/11/2026 |
| Spec aprobada | ✅ solo API; UI en la 004 |
| Plan y tareas | ✅ T1–T10 |
| Implementación y validación | ✅ 238 tests, demo real y MongoDB MCP el 30/11/2026 |

Decisiones: PATCH parcial, orden por alta descendente, búsqueda multi-palabra por
título/autoría/ISBN, borrado permanente, rate limit global y sinopsis del registro editable.
Spec: [`../specs/003-books/spec.md`](../specs/003-books/spec.md).

## F4 en detalle

| Paso | Estado |
| --- | --- |
| Clarificación de la spec `004-frontend` | ✅ 30/11/2026 |
| Spec aprobada | ✅ tokens y shell, listado, ficha y formulario con comprobación de ISBN |
| Plan y tareas | ✅ aprobados el 01/12/2026 |
| Implementación y validación | ✅ T1–T10; 250 tests web; Chrome y MongoDB MCP el 01/12/2026 |

Spec: [`../specs/004-frontend/spec.md`](../specs/004-frontend/spec.md).

T10 cierra la verificación completa y deja el flujo manual documentado en
[`informes/2026-12-01-t10-verificacion.md`](./informes/2026-12-01-t10-verificacion.md).

## F5 en detalle

| Paso | Estado |
| --- | --- |
| Clarificación de la spec `006-discovery-search` | ✅ 01/12/2026 |
| Spec aprobada | ✅ búsqueda por título/autoría/ISBN y alta directa |
| Plan y tareas | ✅ aprobados el 01/12/2026 |
| Implementación y validación | ✅ T1–T10; 571 tests totales; Chrome y MongoDB MCP el 01/12/2026 |

Decisiones: mezcla Open Library + Google Books para título/autoría; modo ISBN con la caché
existente; sin caché de texto; alta directa con `POST /api/books`; sin ISBN exige motivo. Spec:
[`../specs/006-discovery-search/spec.md`](../specs/006-discovery-search/spec.md). Informe:
[`informes/2026-12-01-spec-006-discovery.md`](./informes/2026-12-01-spec-006-discovery.md).

## Mantenimiento

- **Spec 005 (01/12/2026):** un cuerpo con JSON mal formado responde `400 invalid_json` en vez de
  `500`; OpenAPI documenta el ejemplo en `POST /api/books`, `PATCH /api/books/{id}` y
  `POST /api/isbn/validate`. 144 tests de API en verde.
