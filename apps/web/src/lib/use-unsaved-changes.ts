import { useBlocker, useBeforeUnload } from 'react-router';

export type UnsavedChangesGuard = ReturnType<typeof useBlocker>;

/**
 * Bloquea la navegación interna con `useBlocker` y la recarga o el cierre de
 * pestaña con `beforeunload`. El llamador decide qué hacer cuando el bloqueo
 * está activo (`blocker.state === 'blocked'`).
 */
export function useUnsavedChanges(
  shouldBlock: boolean | (() => boolean),
): UnsavedChangesGuard {
  const blocker = useBlocker(shouldBlock);

  useBeforeUnload(
    (event) => {
      const active = typeof shouldBlock === 'function' ? shouldBlock() : shouldBlock;

      if (!active) {
        return;
      }

      event.preventDefault();
      event.returnValue = '';
    },
    { capture: true },
  );

  return blocker;
}
