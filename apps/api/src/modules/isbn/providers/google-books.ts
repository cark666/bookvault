import {
  BOOK_MAX_PUBLISHER_LENGTH,
  ISBN_MAX_AUTHOR_LENGTH,
  ISBN_MAX_AUTHORS,
  ISBN_MAX_PROVIDER_RESULTS,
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

const volumeSchema = z.object({
  volumeInfo: z
    .object({
      title: z.string().optional(),
      authors: z.array(z.string()).optional(),
      publishedDate: z.string().optional(),
      publisher: z.string().optional(),
      description: z.string().optional(),
      imageLinks: z
        .object({
          smallThumbnail: z.string().optional(),
          thumbnail: z.string().optional(),
          large: z.string().optional(),
        })
        .optional(),
      industryIdentifiers: z
        .array(z.object({ type: z.string(), identifier: z.string() }))
        .optional(),
    })
    .optional(),
});

const googleBooksResponseSchema = z.object({
  totalItems: z.number().int().optional(),
  items: z.array(volumeSchema).optional(),
});

export interface GoogleBooksOptions {
  timeoutMs: number;
  apiKey?: string;
  fetchImpl?: FetchLike;
}

type Volume = z.infer<typeof volumeSchema>;
type VolumeInfo = NonNullable<Volume['volumeInfo']>;

function firstNonEmpty(values: Array<string | undefined>): string | undefined {
  return values.map((value) => value?.trim()).find((value): value is string => Boolean(value));
}

function publishedYear(publishedDate: string | undefined): number | undefined {
  const match = publishedDate?.match(/(\d{4})/);

  if (!match?.[1]) {
    return undefined;
  }

  const year = Number(match[1]);

  return Number.isInteger(year) ? year : undefined;
}

function httpsCover(imageLinks: VolumeInfo['imageLinks']): string | undefined {
  const value = firstNonEmpty([
    imageLinks?.large,
    imageLinks?.thumbnail,
    imageLinks?.smallThumbnail,
  ]);

  return value?.startsWith('https://') ? value : undefined;
}

function isbn13Of(info: VolumeInfo, requestedIsbn13: string): string | undefined {
  const identifiers = info.industryIdentifiers ?? [];
  const exact = identifiers.find(
    (identifier) => identifier.type === 'ISBN_13' && identifier.identifier === requestedIsbn13,
  );
  const any = identifiers.find(
    (identifier) =>
      identifier.type === 'ISBN_13' && /^\d{13}$/.test(identifier.identifier),
  );

  return exact?.identifier ?? any?.identifier;
}

function mapRecord(volume: Volume, requestedIsbn13: string): ProviderRecord | null {
  const info = volume.volumeInfo;

  if (!info) {
    return null;
  }

  const title = info.title?.trim();

  if (!title) {
    return null;
  }

  const authors = (info.authors ?? [])
    .map((author) => author.trim())
    .filter((author) => author.length > 0);
  const publisher = firstNonEmpty([info.publisher]);
  const isbn13 = isbn13Of(info, requestedIsbn13);
  const year = publishedYear(info.publishedDate);
  const coverUrl = httpsCover(info.imageLinks);
  const synopsis = normalizeSynopsisText(info.description);

  return {
    provider: 'google_books',
    ...(isbn13 ? { isbn13 } : {}),
    title,
    authors,
    ...(year !== undefined ? { publishedYear: year } : {}),
    ...(publisher ? { publisher } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    ...(synopsis ? { synopsis } : {}),
  };
}

function escapeQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function cleanSearchText(value: string | undefined, max: number): string | undefined {
  if (!value) {
    return undefined;
  }

  const cleaned = truncateText(sanitizePlainText(value), max);

  return cleaned === '' ? undefined : cleaned;
}

function searchIsbn13(info: VolumeInfo): string | undefined {
  const rank = (type: string): number => {
    if (type === 'ISBN_13') {
      return 0;
    }

    return type === 'ISBN_10' ? 1 : 2;
  };
  const identifiers = [...(info.industryIdentifiers ?? [])].sort(
    (left, right) => rank(left.type) - rank(right.type),
  );

  for (const identifier of identifiers) {
    if (identifier.type !== 'ISBN_13' && identifier.type !== 'ISBN_10') {
      continue;
    }

    const normalized = normalizeIsbn(identifier.identifier);

    if (normalized) {
      return normalized.isbn13;
    }
  }

  return undefined;
}

function mapSearchRecord(volume: Volume): ProviderRecord | null {
  const info = volume.volumeInfo;

  if (!info) {
    return null;
  }

  const title = cleanSearchText(info.title, ISBN_MAX_TITLE_LENGTH);

  if (!title) {
    return null;
  }

  const authors = (info.authors ?? [])
    .map((author) => cleanSearchText(author, ISBN_MAX_AUTHOR_LENGTH))
    .filter((author): author is string => author !== undefined)
    .slice(0, ISBN_MAX_AUTHORS);
  const publisher = cleanSearchText(info.publisher, BOOK_MAX_PUBLISHER_LENGTH);
  const isbn13 = searchIsbn13(info);
  const year = publishedYear(info.publishedDate);
  const publishedYearValue = year !== undefined && year >= 1 && year <= 3000 ? year : undefined;
  const coverUrl = httpsCover(info.imageLinks);

  return {
    provider: 'google_books',
    ...(isbn13 ? { isbn13 } : {}),
    title,
    authors,
    ...(publishedYearValue !== undefined ? { publishedYear: publishedYearValue } : {}),
    ...(publisher ? { publisher } : {}),
    ...(coverUrl ? { coverUrl } : {}),
  };
}

export type GoogleBooksProvider = IsbnProvider & CatalogSearchProvider;

/**
 * Google Books es el respaldo. Devuelve todas las ediciones para que el service
 * las puntúe; nunca elige la primera.
 */
export function createGoogleBooksProvider({
  timeoutMs,
  apiKey,
  fetchImpl,
}: GoogleBooksOptions): GoogleBooksProvider {
  return {
    name: 'google_books',
    async lookup(isbn13: string): Promise<ProviderResult> {
      const baseUrl =
        `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}` +
        `&maxResults=${ISBN_MAX_PROVIDER_RESULTS}`;
      const url = apiKey ? `${baseUrl}&key=${encodeURIComponent(apiKey)}` : baseUrl;
      const raw = await fetchJson(url, {
        provider: 'google_books',
        timeoutMs,
        ...(fetchImpl ? { fetchImpl } : {}),
      });
      const parsed = googleBooksResponseSchema.safeParse(raw);

      if (!parsed.success) {
        throw new ProviderError(
          'google_books',
          'parse',
          'El proveedor devolvió una respuesta ilegible',
        );
      }

      const records = (parsed.data.items ?? [])
        .map((volume) => mapRecord(volume, isbn13))
        .filter((record): record is ProviderRecord => record !== null);

      return { provider: 'google_books', records, raw };
    },
    async search({
      mode,
      term,
      limit,
    }: ProviderSearchQuery): Promise<ProviderSearchResult> {
      const prefix = mode === 'title' ? 'intitle' : 'inauthor';
      const query = `${prefix}:"${escapeQuery(term)}"`;
      const baseUrl =
        `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}` +
        `&maxResults=${limit}&startIndex=0&printType=books`;
      const url = apiKey ? `${baseUrl}&key=${encodeURIComponent(apiKey)}` : baseUrl;
      const raw = await fetchJson(url, {
        provider: 'google_books',
        timeoutMs,
        ...(fetchImpl ? { fetchImpl } : {}),
      });
      const parsed = googleBooksResponseSchema.safeParse(raw);

      if (!parsed.success) {
        throw new ProviderError(
          'google_books',
          'parse',
          'El proveedor devolvió una respuesta ilegible',
        );
      }

      const records = (parsed.data.items ?? [])
        .map(mapSearchRecord)
        .filter((record): record is ProviderRecord => record !== null);

      return {
        provider: 'google_books',
        records,
        total: parsed.data.totalItems ?? records.length,
      };
    },
  };
}
