import type { IsbnDifference, IsbnValidationStatus } from '../schemas/isbn.js';
import { normalizeIsbn } from './normalize.js';

export interface RegistrySnapshot {
  registryTitle?: string;
  registryAuthors: string[];
  differences: IsbnDifference[];
}

/**
 * Solo `invalid_isbn` impide guardar. `mismatch`, `not_found` y `no_isbn` se
 * guardan con su aviso.
 */
export function canSaveWithStatus(status: IsbnValidationStatus): boolean {
  return status !== 'invalid_isbn';
}

/**
 * Al cambiar el ISBN se descartan los datos del registro anterior. Si el ISBN
 * es el mismo, el registro se conserva.
 */
export function clearRegistryOnIsbnChange(
  previousIsbn13: string | null | undefined,
  nextIsbn13: string,
  registry: RegistrySnapshot,
): RegistrySnapshot {
  if (previousIsbn13 === nextIsbn13) {
    return registry;
  }

  return { registryAuthors: [], differences: [] };
}

/**
 * Permite a la UI descartar una respuesta que llegó después de cambiar el ISBN.
 */
export function isLookupForIsbn(lookup: { isbn13: string }, currentIsbn: string): boolean {
  return normalizeIsbn(currentIsbn)?.isbn13 === lookup.isbn13;
}
