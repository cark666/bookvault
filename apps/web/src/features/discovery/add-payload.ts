import {
  normalizeText,
  type BookCreateRequest,
  type DiscoveryResult,
  type NoIsbnReason,
} from '@bookvault/shared';

function basePayload(result: DiscoveryResult): Omit<BookCreateRequest, 'isbn' | 'noIsbnReason'> {
  return {
    title: result.title,
    authors: [...result.authors],
    ...(result.publishedYear !== undefined ? { publishedYear: result.publishedYear } : {}),
    ...(result.publisher ? { publisher: result.publisher } : {}),
    ...(result.coverUrl ? { coverUrl: result.coverUrl } : {}),
  };
}

/**
 * Convierte un resultado externo en el cuerpo del alta. Si tiene ISBN se envía
 * para que el servidor lo revalide; si no, el motivo es obligatorio y lo elige
 * el usuario. Nunca se envía ningún estado de validación.
 */
export function toAddPayload(
  result: DiscoveryResult,
  reason?: NoIsbnReason,
): BookCreateRequest {
  const base = basePayload(result);

  if (result.isbn13) {
    return { ...base, isbn: result.isbn13 };
  }

  if (!reason) {
    throw new Error('Se requiere un motivo para añadir un libro sin ISBN');
  }

  return { ...base, noIsbnReason: reason };
}

function authorKey(author: string): string {
  return normalizeText(author).split(' ').filter(Boolean).sort().join(' ');
}

/** Clave estable para React y para el estado local de cada resultado. */
export function resultKey(result: DiscoveryResult): string {
  if (result.isbn13) {
    return result.isbn13;
  }

  const authors = result.authors.map(authorKey).sort().join('|');

  return `${normalizeText(result.title)}|${authors}`;
}
