# Informe — T9: cambios sin guardar, foco, objetivos 40×40 y responsive

**Fecha:** 01/12/2026 · **Spec:** 004-frontend · **Estado:** T9 hecha; T10 pendiente

## 1. Qué problema resolvía la tarea

La interfaz ya permitía crear, editar y borrar libros, pero quedaban cuatro huecos:

1. Se podía perder un formulario a medio rellenar al pulsar «Cancelar», recargar o cerrar la pestaña.
2. El foco se perdía al entrar en la ficha (el `h1` llega después de los esqueletos) y el anillo del
   `h1` aparecía al cargar aunque no es un elemento interactivo.
3. El botón ghost medía 32 px de alto y el requisito pide objetivos táctiles de 40 × 40.
4. En móvil la fila del listado no se apilaba y `prefers-reduced-motion` no desactivaba de verdad las
   transiciones.

T9 cierra esos cuatro frentes sin tocar contratos, API, OpenAPI ni Mongo.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `apps/web/src/lib/use-unsaved-changes.ts` | Hook nuevo: `useBlocker` + `beforeunload`. |
| `apps/web/src/features/books/form/form-values.ts` | `hasUnsavedChanges`, que incluye el interruptor. |
| `apps/web/src/features/books/form/book-form.tsx` | Guardia, confirmación en línea, ref de salida y `data-route-focus`. |
| `apps/web/src/features/books/form/form-page.tsx` | Devuelve el libro guardado y navega tras `reset()`. |
| `apps/web/src/components/layout/app-shell.tsx` | `MutationObserver` para enfocar el título cuando exista. |
| `apps/web/src/features/books/detail/detail-page.tsx` | Foco de ida y vuelta en el borrado. |
| `apps/web/src/features/books/list/delete-book-action.tsx` | Restaura el foco al cancelar (el botón se remonta). |
| `apps/web/src/features/books/list/list-page.tsx` | Foco en el título tras confirmar un borrado. |
| `apps/web/src/styles/tokens.css` | `--ghost-height` a 40 px y duraciones reducidas. |
| `apps/web/src/styles/global.css` | Excepción de anillo solo para `h1[tabindex='-1']`. |
| `apps/web/src/features/books/list/book-row.module.css` | Fila apilada en móvil. |
| `apps/web/src/features/books/form/no-isbn-field.module.css` | Objetivos de 40 px en interruptor y motivos. |
| `DESIGN.md` | Ghost y acción de fila a 40 px. |
| Tests | `form-values`, `form-page`, `detail-page`, `list-page`, `router` y `book-form`. |

## 3. Paso a paso

### 3.1. Test en rojo

Se escribieron primero los tests de:

- `hasUnsavedChanges` (campos sucios e interruptor).
- Salir con cambios → aparece la confirmación; «Seguir editando» conserva el formulario.
- «Salir sin guardar» navega.
- `beforeunload` cancelado con cambios y limpio sin cambios.
- Foco de ida y vuelta en el borrado de ficha y listado.
- Foco del `h1` de la ficha tras cargar y del título al abrir la edición.

`pnpm --filter @bookvault/web test` falló con 12 tests rojos, como se esperaba.

### 3.2. Guardia de cambios

```ts
// apps/web/src/features/books/form/form-values.ts
export function hasUnsavedChanges(isDirty: boolean, noIsbn: boolean, initialNoIsbn: boolean) {
  return isDirty || noIsbn !== initialNoIsbn;
}
```

```ts
// apps/web/src/lib/use-unsaved-changes.ts
import { useBlocker, useBeforeUnload } from 'react-router';

export function useUnsavedChanges(shouldBlock: boolean | (() => boolean)) {
  const blocker = useBlocker(shouldBlock);

  useBeforeUnload((event) => {
    const active = typeof shouldBlock === 'function' ? shouldBlock() : shouldBlock;
    if (!active) return;
    event.preventDefault();
    event.returnValue = '';
  }, { capture: true });

  return blocker;
}
```

En `BookForm`, la condición es `dirty && !allowNavigationRef.current`. Al guardar:

```ts
reset();
allowNavigationRef.current = true;
try { onSaved?.(outcome.book); } finally { allowNavigationRef.current = false; }
```

Así la navegación posterior al guardado no se bloquea aunque el render anterior todavía diga
`dirty`.

### 3.3. Confirmación en línea

La confirmación se pinta dentro del formulario, sin modal:

- Título «Tienes cambios sin guardar».
- Botón secundario «Salir sin guardar» → `blocker.proceed()`.
- Botón primario «Seguir editando» → `blocker.reset()` y foco de vuelta al origen.
- Escape equivale a «Seguir editando».

### 3.4. Foco de ruta

```tsx
// app-shell.tsx
if (!focusTarget()) {
  observer = new MutationObserver(() => {
    if (focusTarget()) observer?.disconnect();
  });
  observer.observe(main, { childList: true, subtree: true });
}
```

`focusTarget` busca primero `[data-route-focus]` y después el `h1`. El título del formulario de
edición lleva `data-route-focus`, así que el foco cae en el campo de título.

### 3.5. Anillo del título

```css
/* global.css */
h1[tabindex='-1']:focus,
h1[tabindex='-1']:focus-visible {
  outline: none;
}
```

Solo afecta al título enfocado por script; los controles mantienen `:focus-visible`.

### 3.6. Borrados con foco

En ficha y fila, el botón «Eliminar» se desmonta mientras se confirma. Al cancelar se marca una
intención y un efecto enfoca el botón recién montado. Al confirmar, el listado enfoca su `h1`.

### 3.7. 40 × 40 y responsive

- `--ghost-height: 40px`.
- `.brand` con `min-height: 40px`.
- Interruptor y motivos con `min-height: 40px`.
- Fila móvil: `flex-wrap`, `.main` a ancho completo, badge a la izquierda y acciones a la derecha.
- Se actualizó `DESIGN.md` para reflejar el ghost de 40 px.

### 3.8. Movimiento reducido

Se descubrió en el navegador que `* { transition-duration: 0.01ms }` perdía contra `.button`. La
solución es bajar los tokens:

```css
@media (prefers-reduced-motion: reduce) {
  :root {
    --duration-fast: 0.01ms;
    --duration-base: 0.01ms;
  }
}
```

## 4. Conceptos técnicos que aparecieron

- **Hook**: función de React que engancha estado o efectos; aquí `useBlocker` y `useBeforeUnload`.
- **Router de datos**: router que soporta bloqueadores; `MemoryRouter` no lo es.
- **`ref`**: caja mutable que cambia al instante, sin esperar al render.
- **`MutationObserver`**: vigilante de cambios del DOM.
- **`:focus-visible`**: anillo solo cuando el foco viene del teclado.
- **Especificidad CSS**: el peso que decide qué regla gana; los media queries no suman.
- **Objetivo táctil**: área mínima que se puede pulsar con el dedo.
- **`prefers-reduced-motion`**: preferencia del sistema para reducir movimiento.

## 5. Comparación mental con Python

- `useBlocker` se parece a envolver una función de salida con una comprobación previa:
  `if dirty and not confirm(): return`.
- El `ref` es como una variable de instancia que se lee en el mismo instante, frente a un estado de
  React que sería una cola de actualizaciones.
- `MutationObserver` es un *callback* que el navegador llama cuando cambia el DOM, similar a un
  `watchdog` de ficheros.

## 6. Cómo verificarlo

```bash
pnpm --filter @bookvault/web test
pnpm check
pnpm --filter @bookvault/web build
```

Resultados: **203 tests web**, typecheck y lint en verde, build sin errores.

Con la API en `4000` y Mongo en `27018`:

1. Abrir `http://localhost:5173/books/new`.
2. Escribir un título y pulsar «Cancelar»: aparece la confirmación y la URL sigue en `/books/new`.
3. «Seguir editando» conserva el título; «Salir sin guardar» vuelve al listado.
4. Entrar en una ficha: el foco está en el `h1` y no se ve anillo.
5. Abrir «Eliminar» y cancelar: el foco vuelve a «Eliminar».
6. Emular 375, 768 y 1280: sin scroll horizontal; fila apilada en móvil.
7. Emular movimiento reducido: `transitionDuration` es `1e-05s`.
8. Revisar la pestaña de red: solo `localhost:4000`; cero peticiones a Open Library o Google Books.
9. Consola sin errores (solo los avisos de desarrollo de Vite y React DevTools).

## 7. Qué queda pendiente

- **T10**: recorrido completo con Chrome DevTools (alta `verified`/`mismatch`/`not_found`, sin ISBN,
  edición con cambio de ISBN, `409`, `429`, `503` y borrado), MongoDB MCP, `pnpm audit` y cierre.
- Corregir el JSON malformado que la API responde con `500` en vez de `400` (fuera de la spec 004).
- Actualizar `zod`, `zod-to-openapi` y `vitest` para cerrar el audit.
