import { isbn10ToIsbn13, isValidIsbn10, isValidIsbn13 } from './checksum.js';

export interface NormalizedIsbn {
  isbn10?: string;
  isbn13: string;
  sourceFormat: 'isbn10' | 'isbn13';
}

function compact(value: string): string {
  return value.replace(/[-\s]/g, '').toUpperCase();
}

/**
 * Convierte la entrada del usuario al ISBN-13 canónico. Acepta guiones,
 * espacios y una `x` final; rechaza prefijos, otros separadores y checksums
 * incorrectos.
 */
export function normalizeIsbn(input: string): NormalizedIsbn | null {
  const isbn = compact(input);

  if (isbn.length === 10) {
    if (!isValidIsbn10(isbn)) {
      return null;
    }

    const isbn13 = isbn10ToIsbn13(isbn);

    if (!isbn13) {
      return null;
    }

    return { isbn10: isbn, isbn13, sourceFormat: 'isbn10' };
  }

  if (isbn.length === 13) {
    if (!isValidIsbn13(isbn)) {
      return null;
    }

    return { isbn13: isbn, sourceFormat: 'isbn13' };
  }

  return null;
}
