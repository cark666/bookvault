# BookVault — documentación del proceso

Portada de la documentación **PBL** (Project-Based Learning): aquí se explica cómo se está
construyendo BookVault, por qué se toma cada decisión y cómo reproducirlo desde cero.

## Estado (30/11/2026)

- **Fase actual:** spec `002-isbn` en curso, **T1–T8 hechas** (núcleo, proveedores, caché,
  service y endpoint).
- **Tests:** 134 en verde (54 de `@bookvault/shared`, 80 de `@bookvault/api`).
- **Siguiente:** T9, documentar `POST /api/isbn/validate` en OpenAPI.
- **Sin catálogo ni interfaz todavía:** no hay libros ni frontend.

## Cómo leer esta documentación

1. Si es tu primera vez: `01_SETUP.md` → `03_PASO_A_PASO.md` → `04_CONCEPTOS.md`.
2. Si vienes a retomar el trabajo: `HANDOFF.md` y `ROADMAP.md`, y luego `03`.
3. Si algo falla: `05_ERRORES_Y_SOLUCIONES.md`.
4. Si te preguntas "¿por qué así?": `08_DECISIONES.md`.

## Documentos

| Archivo | Para qué |
| --- | --- |
| `HANDOFF.md` | Relevo: estado real y siguiente acción |
| `PUBLICAR_EN_GITHUB.md` | Comandos para crear el repositorio y subirlo |
| `SPEC.md` | Contrato del proyecto (qué debe hacer) |
| `ROADMAP.md` | Fases e hitos con estado |
| `00_GLOSARIO.md` | Términos explicados |
| `01_SETUP.md` | Entorno desde cero |
| `02_ARQUITECTURA.md` | Estructura, capas y contrato visual |
| `03_PASO_A_PASO.md` | Construcción paso a paso |
| `04_CONCEPTOS.md` | Fundamentos de programación detrás del código |
| `05_ERRORES_Y_SOLUCIONES.md` | Errores reales y su causa raíz |
| `06_SIGUIENTE_NIVEL.md` | Ideas y mejoras futuras |
| `07_COMANDOS_Y_MANUAL.md` | Comandos y uso |
| `08_DECISIONES.md` | Registro de decisiones (ADR) |
| `09_CHANGELOG.md` | Diario de progreso |
| `informes/` | Informes por tarea |

## Documentación de gobernanza (no PBL)

- `constitution.md` — 6 principios innegociables.
- `templates/` — plantillas de spec, plan y tareas.
- `../specs/001-base/` — spec, plan y tareas de la base ejecutable.
- `../DESIGN.md` — especificación visual de la interfaz.
