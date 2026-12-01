import {
  BOOK_MAX_PUBLISHER_LENGTH,
  ISBN_MAX_AUTHOR_LENGTH,
  ISBN_MAX_AUTHORS,
  ISBN_MAX_TITLE_LENGTH,
  normalizeIsbn,
  normalizeSynopsisText,
  sanitizePlainText,
  truncateText,
} from '@bookvault/shared';
import { z } from 'zod';

import { fetchJson, type FetchLike } from './http.js';
import {
  ProviderError,
  type CatalogSearchProvider,
  type IsbnProvider,
  type ProviderRecord,
  type ProviderResult,
  type ProviderSearchQuery,
  type ProviderSearchResult,
} from './provider.js';

const openLibraryItemSchema = z.object({
  title: z.string().optional(),
  authors: z.array(z.object({ name: z.string() })).optional(),
  publish_date: z.string().optional(),
  publishers: z.array(z.object({ name: z.string() })).optional(),
  cover: z
    .object({
      small: z.string().optional(),
      medium: z.string().optional(),
      large: z.string().optional(),
    })
    .optional(),
  identifiers: z
    .object({
      isbn_13: z.array(z.string()).optional(),
      isbn_10: z.array(z.string()).optional(),
    })
    .optional(),
});

const openLibraryResponseSchema = z.record(z.string(), openLibraryItemSchema);

const editionSchema = z.object({
  description: z.union([z.string(), z.object({ value: z.string() })]).optional(),
});

const searchDocSchema = z.object({
  title: z.string().optional(),
  author_name: z.union([z.string(), z.array(z.string())]).optional(),
  first_publish_year: z.number().int().optional(),
  publisher: z.union([z.string(), z.array(z.string())]).optional(),
  isbn: z.union([z.string(), z.array(z.string())]).optional(),
  cover_i: z.number().int().optional(),
});

const searchResponseSchema = z.object({
  num_found: z.number().int().optional(),
  numFound: z.number().int().optional(),
  docs: z.array(searchDocSchema).optional(),
});

const SEARCH_FIELDS = 'title,author_name,first_publish_year,publisher,isbn,cover_i';

export interface OpenLibraryOptions {
  timeoutMs: number;
  userAgent: string;
  fetchImpl?: FetchLike;
}

type OpenLibraryItem = z.infer<typeof openLibraryItemSchema>;

type SearchDoc = z.infer<typeof searchDocSchema>;

function firstNonEmpty(values: Array<string | undefined>): string | undefined {
  return values.map((value) => value?.trim()).find((value): value is string => Boolean(value));
}

function publishedYear(publishDate: string | undefined): number | undefined {
  const match = publishDate?.match(/(\d{4})/);

  if (!match?.[1]) {
    return undefined;
  }

  const year = Number(match[1]);

  return Number.isInteger(year) ? year : undefined;
}

function httpsCover(cover: OpenLibraryItem['cover']): string | undefined {
  const value = firstNonEmpty([cover?.large, cover?.medium, cover?.small]);

  return value?.startsWith('https://') ? value : undefined;
}

function asArray(value: string | string[] | undefined): string[] {
  if (value === undefined) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function cleanSearchText(value: string | undefined, max: number): string | undefined {
  if (!value) {
    return undefined;
  }

  const cleaned = truncateText(sanitizePlainText(value), max);

  return cleaned === '' ? undefined : cleaned;
}

function searchIsbn13(value: string | string[] | undefined): string | undefined {
  for (const candidate of asArray(value)) {
    const normalized = normalizeIsbn(candidate);

    if (normalized) {
      return normalized.isbn13;
    }
  }

  return undefined;
}

function searchCover(coverId: number | undefined): string | undefined {
  return coverId !== undefined
    ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
    : undefined;
}

function mapSearchRecord(item: SearchDoc): ProviderRecord | null {
  const title = cleanSearchText(item.title, ISBN_MAX_TITLE_LENGTH);

  if (!title) {
    return null;
  }

  const authors = asArray(item.author_name)
    .map((author) => cleanSearchText(author, ISBN_MAX_AUTHOR_LENGTH))
    .filter((author): author is string => author !== undefined)
    .slice(0, ISBN_MAX_AUTHORS);
  const publisher = asArray(item.publisher)
    .map((value) => cleanSearchText(value, BOOK_MAX_PUBLISHER_LENGTH))
    .find((value): value is string => value !== undefined);
  const year = item.first_publish_year;
  const publishedYear = year !== undefined && year >= 1 && year <= 3000 ? year : undefined;
  const isbn13 = searchIsbn13(item.isbn);
  const coverUrl = searchCover(item.cover_i);

  return {
    provider: 'open_library',
    ...(isbn13 ? { isbn13 } : {}),
    title,
    authors,
    ...(publishedYear !== undefined ? { publishedYear } : {}),
    ...(publisher ? { publisher } : {}),
    ...(coverUrl ? { coverUrl } : {}),
  };
}

function mapRecord(
  key: string,
  item: OpenLibraryItem,
  requestedIsbn13: string,
): ProviderRecord | null {
  const title = item.title?.trim();

  if (!title) {
    return null;
  }

  const authors = (item.authors ?? [])
    .map((author) => author.name.trim())
    .filter((author) => author.length > 0);
  const publisher = firstNonEmpty((item.publishers ?? []).map((entry) => entry.name));
  const isbn13 =
    item.identifiers?.isbn_13?.find((value) => value === requestedIsbn13) ??
    (key === `ISBN:${requestedIsbn13}` ? requestedIsbn13 : undefined);
  const year = publishedYear(item.publish_date);
  const coverUrl = httpsCover(item.cover);

  return {
    provider: 'open_library',
    ...(isbn13 ? { isbn13 } : {}),
    title,
    authors,
    ...(year !== undefined ? { publishedYear: year } : {}),
    ...(publisher ? { publisher } : {}),
    ...(coverUrl ? { coverUrl } : {}),
  };
}

export type OpenLibraryProvider = IsbnProvider & CatalogSearchProvider;

/**
 * Open Library es la fuente principal. La URL es fija y solo se le pasa el
 * ISBN-13; el User-Agent identifica la aplicación.
 */
export function createOpenLibraryProvider({
  timeoutMs,
  userAgent,
  fetchImpl,
}: OpenLibraryOptions): OpenLibraryProvider {
  /**
   * La consulta `jscmd=data` no incluye descripción. Se pide a la edición de
   * forma best-effort: si falla, tarda o no la tiene, el registro se devuelve
   * igual y la validación no cambia.
   */
  async function editionSynopsis(isbn13: string): Promise<string | undefined> {
    try {
      const raw = await fetchJson(`https://openlibrary.org/isbn/${isbn13}.json`, {
        provider: 'open_library',
        timeoutMs,
        headers: { 'User-Agent': userAgent },
        ...(fetchImpl ? { fetchImpl } : {}),
      });
      const parsed = editionSchema.safeParse(raw);

      if (!parsed.success) {
        return undefined;
      }

      const description = parsed.data.description;

      return normalizeSynopsisText(
        typeof description === 'string' ? description : description?.value,
      );
    } catch {
      return undefined;
    }
  }

  return {
    name: 'open_library',
    async lookup(isbn13: string): Promise<ProviderResult> {
      const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn13}&format=json&jscmd=data`;
      const raw = await fetchJson(url, {
        provider: 'open_library',
        timeoutMs,
        headers: { 'User-Agent': userAgent },
        ...(fetchImpl ? { fetchImpl } : {}),
      });
      const parsed = openLibraryResponseSchema.safeParse(raw);

      if (!parsed.success) {
        throw new ProviderError(
          'open_library',
          'parse',
          'El proveedor devolvió una respuesta ilegible',
        );
      }

      const records = Object.entries(parsed.data)
        .map(([key, item]) => mapRecord(key, item, isbn13))
        .filter((record): record is ProviderRecord => record !== null);
      const exact = records.find((record) => record.isbn13 === isbn13);

      if (exact && !exact.synopsis) {
        const synopsis = await editionSynopsis(isbn13);

        if (synopsis) {
          exact.synopsis = synopsis;
        }
      }

      return { provider: 'open_library', records, raw };
    },
    async search({
      mode,
      term,
      limit,
    }: ProviderSearchQuery): Promise<ProviderSearchResult> {
      const parameter = mode === 'title' ? 'title' : 'author';
      const url =
        `https://openlibrary.org/search.json?${parameter}=${encodeURIComponent(term)}` +
        `&limit=${limit}&fields=${SEARCH_FIELDS}`;
      const raw = await fetchJson(url, {
        provider: 'open_library',
        timeoutMs,
        headers: { 'User-Agent': userAgent },
        ...(fetchImpl ? { fetchImpl } : {}),
      });
      const parsed = searchResponseSchema.safeParse(raw);

      if (!parsed.success) {
        throw new ProviderError(
          'open_library',
          'parse',
          'El proveedor devolvió una respuesta ilegible',
        );
      }

      const records = (parsed.data.docs ?? [])
        .map(mapSearchRecord)
        .filter((record): record is ProviderRecord => record !== null);

      return {
        provider: 'open_library',
        records,
        total: parsed.data.num_found ?? parsed.data.numFound ?? records.length,
      };
    },
  };
}
