import { BOOK_ID_PATTERN } from '@bookvault/shared';

/** Evita pedir una ficha con un id que no puede existir. */
export function isValidBookId(id: string | undefined): boolean {
  return typeof id === 'string' && BOOK_ID_PATTERN.test(id);
}
