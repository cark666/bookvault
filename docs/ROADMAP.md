# ROADMAP — fases y estado

Última actualización: 30/11/2026

| Fase | Contenido | Estado | Requisitos |
| --- | --- | --- | --- |
| F0 | Gobernanza: constitución, plantillas y proceso SDD | ✅ hecho | — |
| F1 | Base ejecutable: monorepo, salud, contratos, seguridad | ✅ hecho (30/11/2026) | RF-01…RF-06 |
| F2 | Módulo ISBN: checksum, normalización, proveedores y caché | 🔄 implementación en curso, T1–T6 hechas (30/11/2026) | RF-11, RF-12 |
| F3 | CRUD de libros con validación y OpenAPI | ⬜ pendiente | RF-10 |
| F4 | Frontend: tokens, shell, listado, detalle y formulario | ⬜ pendiente | RF-13 |
| F5 | Despliegue en Hetzner, backups y e2e | ⬜ pendiente | — |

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
| Spec `002-isbn` | ✅ aprobada |
| Plan y tareas | ✅ aprobados |
| Implementación y validación | 🔄 T1–T6 hechas; T7…T10 pendientes |

Spec: [`../specs/002-isbn/spec.md`](../specs/002-isbn/spec.md).
