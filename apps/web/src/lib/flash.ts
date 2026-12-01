/**
 * Mensaje breve que viaja en `location.state.flash` entre pantallas, p. ej.
 * «Libro creado» o «Libro eliminado: …». Se consume una sola vez.
 */
export function flashOf(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('flash' in state)) {
    return undefined;
  }

  const flash = (state as { flash?: unknown }).flash;

  return typeof flash === 'string' ? flash : undefined;
}
