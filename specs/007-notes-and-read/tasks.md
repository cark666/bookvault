# Tareas 007 — Notas y estado de lectura

Spec: [spec.md](./spec.md) · Plan: [plan.md](./plan.md) · Estado: pendiente

Reglas: una tarea cada vez, test primero en rojo, `pnpm test` y `pnpm check` en verde antes de
marcarla, 20–30 min por tarea y ninguna tarea fuera de la spec. Más de 10 tareas: dividir la spec.

## Tareas

- [ ] **T1. Contrato compartido de notas y lectura.** RF-1, RF-3, RF-4, RF-8, RF-9, RF-18, RF-23
  - `BOOK_MAX_NOTES_LENGTH`, `BOOK_MAX_NOTES_INPUT_LENGTH` y `BOOK_READ_FILTERS`.
  - `normalizeNotesText` con párrafos, saneado y recorte por puntos de código.
  - `notes` e `isRead` en `bookSchema`; `isRead` en `bookSummarySchema`; alta con
    `isRead.default(false)`; PATCH con `isRead` opcional **sin** `default`; `read` en
    `bookListQuerySchema`.
  - Hecho cuando: los tests de `text.test.ts` y `books.test.ts` cubren párrafos, HTML, límites,
    `isRead` inválido y `notes: null`; `pnpm --filter @bookvault/shared test` está en verde.

- [ ] **T2. Persistencia y filtro en el repositorio.** RF-5, RF-8, RF-10, RF-18, RF-25
  - `books.model.ts`: `notes` e `isRead` con `default: false`, sin índices nuevos.
  - `books.repository.ts`: `BookRecord.isRead` obligatorio, `notes` opcional, `UnsettableBookField`
    con `notes`, `toRecord` con `document.isRead ?? false` y filtro `read`.
  - Hecho cuando: la integración lee un documento antiguo como `isRead: false` y filtra leídos y
    pendientes; no hay colecciones ni índices nuevos.

- [ ] **T3. Servicio de alta y edición.** RF-1, RF-2, RF-5, RF-6, RF-9–RF-16
  - `create`: normaliza notas y aplica `isRead` por defecto.
  - `update`: solo cambia `notes`/`isRead` si la clave está presente; `notes: null` borra.
  - `list`: pasa `read` al repositorio.
  - `toBook` y `toBookSummary`: `isRead` siempre; `notes` solo en la ficha.
  - Hecho cuando: los tests cubren alta con notas, borrado con `null`, PATCH de solo `isRead`,
    cambio de ISBN que conserva notas y lectura, y filtro.

- [ ] **T4. OpenAPI.** RF-23, RF-24
  - Ejemplos y descripciones de `notes`/`isRead` en alta, PATCH, ficha y resumen.
  - Parámetro `read=read|unread` en el listado.
  - Hecho cuando: `/openapi.json` publica los campos y el parámetro, y `openapi.test.ts` está en
    verde.

- [ ] **T5. Formulario de alta y edición.** RF-26
  - `form-values.ts`: `notes: ''` e `isRead: false`; valores desde el libro.
  - `payload.ts`: diff de notas y lectura.
  - `book-form.tsx`: `textarea` con contador y switch “Leído”; `read-field.tsx` y estilos.
  - Hecho cuando: los tests de valores, payload y formulario cubren alta, edición, borrado de
    notas y cambio de lectura.

- [ ] **T6. Botón rápido en el listado.** RF-11–RF-13, RF-29–RF-31
  - `useToggleRead` con actualización optimista y rollback.
  - `read-toggle.tsx`: icono, texto, `aria-pressed`, nombre accesible con el título, estado
    pendiente y error en línea.
  - `book-row.tsx`: integración sin navegar.
  - Hecho cuando: el test comprueba un solo `PATCH`, el cambio visual, el rollback al fallar y que
    la fila no navega.

- [ ] **T7. Filtro leídos/pendientes.** RF-17–RF-22
  - `list-query.ts`: parseo, serialización, valor inválido y `hasActiveFilters`.
  - `list-controls.tsx`: selector “Lectura”.
  - `list-page.tsx`: cambio de filtro, página 1, anuncio y limpieza.
  - `books.api.ts`: enviar `read`.
  - Hecho cuando: la URL `?read=read|unread` se restaura, se combina con búsqueda y estado, y el
    estado sin resultados es distinto del catálogo vacío.

- [ ] **T8. Ficha del libro.** RF-7, RF-27, RF-28
  - Sección “Notas” con párrafos y sin HTML.
  - Estado “Leído”/“Pendiente” en modo lectura, sin botón.
  - Hecho cuando: los tests cubren notas presentes, notas ausentes y ambos estados.

- [ ] **T9. Verificación y guía de aprendizaje.** RF-1–RF-34
  - `pnpm -r --workspace-concurrency=1 test`, `pnpm check` y `pnpm build`.
  - Chrome DevTools: alta, edición, borrado de notas, botón rápido, filtro, ficha, 375/1280 px y
    consola limpia.
  - MongoDB MCP: documentos con `notes`/`isRead`, sin colecciones ni índices nuevos.
  - Escribir `docs/aprendizaje/007-notas-y-leido.md` con el código real, comentarios y checklist.
  - Hecho cuando: la verificación está anotada y la guía permite reproducir la implementación.

- [ ] **T10. Revertir el código y cerrar la entrega.** RF-25
  - Copia previa de cada archivo tocado y restauración selectiva; borrar los archivos nuevos de
    código y tests.
  - Mantener spec, plan, tareas y guía. No marcar la spec como `implementada`.
  - Actualizar `MEMORY.md` y `HANDOFF.md` con el estado real.
  - Hecho cuando: `git status` no muestra cambios de código de la 007 y la documentación queda
    coherente.

## Validación

- [ ] `pnpm -r --workspace-concurrency=1 test` en verde.
- [ ] `pnpm check` en verde.
- [ ] `pnpm build` sin errores.
- [ ] OpenAPI actualizado y `/openapi.json` válido.
- [ ] Verificación con Chrome DevTools y MongoDB MCP.
- [ ] `pnpm audit` anotado sin vulnerabilidades nuevas.
- [ ] Spec, `MEMORY.md` y `HANDOFF.md` actualizados.
- [ ] Cambios sin commitear y sin tocar el índice de git.
