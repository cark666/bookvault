# Specs

Una carpeta por funcionalidad: `NNN-nombre-en-kebab-case/` con `spec.md`, `plan.md` y `tasks.md`.
Plantillas en `docs/templates/`. Numeración consecutiva y sin reutilizar números.

| Spec | Estado | Resumen |
| --- | --- | --- |
| [001-base](./001-base/spec.md) | implementada | Base ejecutable: arranque, configuración, salud, contratos y verificación. |
| [002-isbn](./002-isbn/spec.md) | implementada | Normalización y checksum, proveedores, caché de 30 días y estados de validación. |
| [003-books](./003-books/spec.md) | implementada | Catálogo: alta, listado, búsqueda, ficha, edición parcial con revalidación y borrado. |
| [004-frontend](./004-frontend/spec.md) | implementada | Interfaz: tokens y shell, listado, ficha y formulario con comprobación de ISBN. |
| [005-api-json-errors](./005-api-json-errors/spec.md) | implementada | Mantenimiento: un cuerpo JSON mal formado responde `400 invalid_json`, no `500`. |
| [006-discovery-search](./006-discovery-search/spec.md) | implementada | Búsqueda externa por ISBN, título o autoría y alta directa desde los resultados. |
| [007-notes-and-read](./007-notes-and-read/spec.md) | aprobada | Notas personales, estado de lectura, botón rápido y filtro leídos/pendientes. |
