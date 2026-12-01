# Tareas 005 — Cuerpo JSON mal formado

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Estado: implementada

## Tareas

- [x] **T1. Mapear el JSON mal formado a 400 y documentarlo.** RF-1…RF-5
  - Hecho cuando: un test unitario y otro HTTP demuestran que `entity.parse.failed` responde
    `400 invalid_json` sin filtrar el mensaje del parser; el 413, el 429, `AppError` y
    `validation_error` siguen igual; OpenAPI incluye el ejemplo `invalidJson` en
    `POST /api/books`, `PATCH /api/books/{id}` y `POST /api/isbn/validate`;
    `pnpm --filter @bookvault/api test` y `pnpm check` en verde; `MEMORY.md` y `HANDOFF.md`
    actualizados.

## Validación

- [x] Tests unitarios y HTTP en verde (144 API).
- [x] OpenAPI actualizado y sin cambios de contrato de éxito.
- [x] Cambios sin commitear y sin tocar el índice.
