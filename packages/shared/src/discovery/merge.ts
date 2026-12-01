import { normalizeText } from '../isbn/compare.js';
import type { DiscoveryProvider, DiscoveryResult } from '../schemas/discovery.js';

export interface DiscoverySourceRecord {
  provider: DiscoveryProvider;
  title: string;
  authors: string[];
  isbn13?: string;
  publishedYear?: number;
  publisher?: string;
  coverUrl?: string;
}

function authorKey(author: string): string {
  return normalizeText(author).split(' ').filter(Boolean).sort().join(' ');
}

/**
 * Clave de deduplicación sin ISBN: título y autoría normalizados. Las palabras
 * de cada autoría se ordenan para que "Eco, Umberto" y "Umberto Eco" coincidan.
 */
export function titleAuthorsKey(
  record: Pick<DiscoverySourceRecord, 'title' | 'authors'>,
): string {
  const authors = record.authors.map(authorKey).sort().join('|');

  return `${normalizeText(record.title)}|${authors}`;
}

function interleave(
  openLibrary: DiscoverySourceRecord[],
  googleBooks: DiscoverySourceRecord[],
): DiscoverySourceRecord[] {
  const records: DiscoverySourceRecord[] = [];
  const length = Math.max(openLibrary.length, googleBooks.length);

  for (let index = 0; index < length; index += 1) {
    const fromOpenLibrary = openLibrary[index];
    const fromGoogleBooks = googleBooks[index];

    if (fromOpenLibrary) {
      records.push(fromOpenLibrary);
    }

    if (fromGoogleBooks) {
      records.push(fromGoogleBooks);
    }
  }

  return records;
}

function toResult(record: DiscoverySourceRecord): DiscoveryResult {
  return {
    providers: [record.provider],
    title: record.title,
    authors: [...record.authors],
    ...(record.isbn13 ? { isbn13: record.isbn13 } : {}),
    ...(record.publishedYear !== undefined ? { publishedYear: record.publishedYear } : {}),
    ...(record.publisher ? { publisher: record.publisher } : {}),
    ...(record.coverUrl ? { coverUrl: record.coverUrl } : {}),
    alreadyInLibrary: false,
  };
}

function mergeInto(target: DiscoveryResult, source: DiscoverySourceRecord): void {
  if (!target.providers.includes(source.provider)) {
    target.providers.push(source.provider);
  }

  if (!target.isbn13 && source.isbn13) {
    target.isbn13 = source.isbn13;
  }

  if (target.publishedYear === undefined && source.publishedYear !== undefined) {
    target.publishedYear = source.publishedYear;
  }

  if (!target.publisher && source.publisher) {
    target.publisher = source.publisher;
  }

  if (!target.coverUrl && source.coverUrl) {
    target.coverUrl = source.coverUrl;
  }

  if (target.authors.length === 0 && source.authors.length > 0) {
    target.authors = [...source.authors];
  }
}

/**
 * Mezcla los resultados de las dos fuentes por turnos y los deduplica. Si el
 * ISBN coincide, o si un resultado sin ISBN coincide por título y autoría con
 * uno que sí lo tiene, se fusionan en una sola ficha. Dos ISBN distintos son
 * ediciones distintas y no se fusionan.
 */
export function mergeDiscoveryResults(
  openLibrary: DiscoverySourceRecord[],
  googleBooks: DiscoverySourceRecord[],
): DiscoveryResult[] {
  const results: DiscoveryResult[] = [];
  const byIsbn = new Map<string, DiscoveryResult>();
  const byTitleAuthors = new Map<string, DiscoveryResult>();

  for (const record of interleave(openLibrary, googleBooks)) {
    const key = titleAuthorsKey(record);
    const existingByIsbn = record.isbn13 ? byIsbn.get(record.isbn13) : undefined;
    const existingByTitle = byTitleAuthors.get(key);

    if (existingByIsbn) {
      mergeInto(existingByIsbn, record);
      continue;
    }

    if (record.isbn13 && existingByTitle && !existingByTitle.isbn13) {
      mergeInto(existingByTitle, record);
      byIsbn.set(record.isbn13, existingByTitle);
      continue;
    }

    if (!record.isbn13 && existingByTitle) {
      mergeInto(existingByTitle, record);
      continue;
    }

    const result = toResult(record);
    results.push(result);

    if (record.isbn13) {
      byIsbn.set(record.isbn13, result);
    }

    if (!byTitleAuthors.has(key)) {
      byTitleAuthors.set(key, result);
    }
  }

  return results;
}

/** Marca los resultados cuyo ISBN ya existe en la biblioteca, sin mutar la entrada. */
export function markAlreadyInLibrary(
  results: DiscoveryResult[],
  isbns: ReadonlySet<string>,
): DiscoveryResult[] {
  return results.map((result) => ({
    ...result,
    providers: [...result.providers],
    authors: [...result.authors],
    alreadyInLibrary: result.isbn13 !== undefined && isbns.has(result.isbn13),
  }));
}

/** Coloca el registro exacto de una búsqueda por ISBN antes que las demás ediciones. */
export function sortExactIsbnFirst(
  results: DiscoveryResult[],
  isbn13: string,
): DiscoveryResult[] {
  return [...results].sort((left, right) => {
    const leftExact = left.isbn13 === isbn13 ? 1 : 0;
    const rightExact = right.isbn13 === isbn13 ? 1 : 0;

    return rightExact - leftExact;
  });
}
