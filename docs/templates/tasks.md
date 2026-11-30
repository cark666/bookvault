# Tareas NNN — <Nombre de la funcionalidad>

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Estado: pendiente | en curso | implementada

Reglas: una tarea cada vez, test primero en rojo, `pnpm test` y `pnpm check` en verde antes de
marcarla, 20–30 min por tarea y ninguna tarea fuera de la spec. Más de 10 tareas: dividir la spec.

## Tareas

- [ ] **T1. <Descripción>.** RF-x, RF-y
  - Hecho cuando: <comprobación verificable>.
- [ ] **T2. <Descripción>.** RF-z
  - Hecho cuando: <comprobación verificable>.

## Validación

- [ ] `pnpm test` y `pnpm check` en verde en los paquetes afectados.
- [ ] `pnpm --filter @bookvault/web build` sin errores (si se tocó el frontend).
- [ ] OpenAPI actualizado y `/openapi.json` válido (si cambió el contrato).
- [ ] Verificación con Chrome DevTools y MongoDB MCP (si aplica).
- [ ] Spec y `MEMORY.md` actualizados; cambios sin commitear.
