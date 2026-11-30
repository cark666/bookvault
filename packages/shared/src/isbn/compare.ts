import { ISBN_TITLE_SIMILARITY_THRESHOLD } from '../constants/isbn.js';
import type { IsbnDifference } from '../schemas/isbn.js';

/**
 * Normaliza texto para comparar: minúsculas, sin acentos, sin puntuación y con
 * espacios colapsados.
 */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let row = 1; row <= a.length; row += 1) {
    const current = new Array<number>(b.length + 1).fill(0);
    current[0] = row;

    for (let column = 1; column <= b.length; column += 1) {
      const cost = a.charAt(row - 1) === b.charAt(column - 1) ? 0 : 1;

      current[column] = Math.min(
        (current[column - 1] ?? 0) + 1,
        (previous[column] ?? 0) + 1,
        (previous[column - 1] ?? 0) + cost,
      );
    }

    previous = current;
  }

  return previous[b.length] ?? 0;
}

/**
 * Similitud entre 0 y 1: 1 − distancia de Levenshtein / longitud máxima.
 */
export function titleSimilarity(a: string, b: string): number {
  const left = normalizeText(a);
  const right = normalizeText(b);

  if (!left && !right) {
    return 1;
  }

  if (!left || !right) {
    return 0;
  }

  const distance = levenshtein(left, right);

  return 1 - distance / Math.max(left.length, right.length);
}

function authorTokens(value: string): string[] {
  return normalizeText(value).split(' ').filter(Boolean).sort();
}

/**
 * Considera que dos listas de autores coinciden si al menos un nombre tiene las
 * mismas palabras, sin importar el orden ni las iniciales.
 */
export function authorsMatch(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) {
    return false;
  }

  return a.some((authorA) => {
    const tokensA = authorTokens(authorA);

    return b.some((authorB) => {
      const tokensB = authorTokens(authorB);

      return (
        tokensA.length === tokensB.length &&
        tokensA.every((token, index) => token === tokensB[index])
      );
    });
  });
}

export interface SubmittedMetadata {
  title: string;
  authors: string[];
  publishedYear?: number;
  publisher?: string;
}

export interface RegistryMetadata {
  title: string;
  authors: string[];
  publishedYear?: number;
  publisher?: string;
}

export interface Classification {
  status: 'verified' | 'mismatch';
  differences: IsbnDifference[];
}

/**
 * Decide `verified` o `mismatch` con el título y la autoría. Año y editorial
 * solo se registran como diferencias informativas.
 */
export function classifyRecord(
  submitted: SubmittedMetadata,
  registry: RegistryMetadata,
): Classification {
  const similarity = titleSimilarity(submitted.title, registry.title);
  const sameAuthors = authorsMatch(submitted.authors, registry.authors);
  const differences: IsbnDifference[] = [];

  if (similarity < ISBN_TITLE_SIMILARITY_THRESHOLD) {
    differences.push({
      field: 'title',
      submitted: submitted.title,
      registry: registry.title,
    });
  }

  if (!sameAuthors) {
    differences.push({
      field: 'authors',
      submitted: submitted.authors.join(', '),
      registry: registry.authors.join(', '),
    });
  }

  if (
    submitted.publishedYear !== undefined &&
    registry.publishedYear !== undefined &&
    submitted.publishedYear !== registry.publishedYear
  ) {
    differences.push({
      field: 'year',
      submitted: String(submitted.publishedYear),
      registry: String(registry.publishedYear),
    });
  }

  if (
    submitted.publisher !== undefined &&
    registry.publisher !== undefined &&
    normalizeText(submitted.publisher) !== normalizeText(registry.publisher)
  ) {
    differences.push({
      field: 'publisher',
      submitted: submitted.publisher,
      registry: registry.publisher,
    });
  }

  return {
    status: similarity >= ISBN_TITLE_SIMILARITY_THRESHOLD && sameAuthors ? 'verified' : 'mismatch',
    differences,
  };
}
