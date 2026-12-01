import {
  DISCOVERY_PROVIDER_POOL,
  buildDiscoveryPage,
  markAlreadyInLibrary,
  mergeDiscoveryResults,
  normalizeIsbn,
  sortExactIsbnFirst,
  type DiscoveryResult,
  type DiscoverySearchQuery,
  type DiscoverySearchResponse,
  type DiscoverySourceRecord,
} from '@bookvault/shared';

import { AppError } from '../../shared/errors.js';
import type { IsbnValidationService } from '../isbn/isbn.service.js';
import {
  ProviderError,
  type CatalogSearchProvider,
  type ProviderRecord,
} from '../isbn/providers/provider.js';

export interface LibraryIsbnLookup {
  findExistingIsbns(isbns: string[]): Promise<string[]>;
}

export interface DiscoveryService {
  search(query: DiscoverySearchQuery): Promise<DiscoverySearchResponse>;
}

export interface DiscoveryServiceOptions {
  openLibrary: CatalogSearchProvider;
  googleBooks: CatalogSearchProvider;
  isbnService: Pick<IsbnValidationService, 'lookup'>;
  library: LibraryIsbnLookup;
}

function invalidIsbnError(): AppError {
  return new AppError('invalid_isbn', 400, 'El ISBN no es válido');
}

function providersUnavailableError(): AppError {
  return new AppError(
    'providers_unavailable',
    503,
    'Las fuentes de libros no están disponibles; inténtalo de nuevo',
  );
}

function toSourceRecord(record: ProviderRecord): DiscoverySourceRecord {
  return {
    provider: record.provider,
    title: record.title,
    authors: [...record.authors],
    ...(record.isbn13 ? { isbn13: record.isbn13 } : {}),
    ...(record.publishedYear !== undefined ? { publishedYear: record.publishedYear } : {}),
    ...(record.publisher ? { publisher: record.publisher } : {}),
    ...(record.coverUrl ? { coverUrl: record.coverUrl } : {}),
  };
}

function splitByProvider(records: ProviderRecord[]): {
  openLibrary: DiscoverySourceRecord[];
  googleBooks: DiscoverySourceRecord[];
} {
  return {
    openLibrary: records
      .filter((record) => record.provider === 'open_library')
      .map(toSourceRecord),
    googleBooks: records
      .filter((record) => record.provider === 'google_books')
      .map(toSourceRecord),
  };
}

/**
 * Service de descubrimiento. En título/autoría consulta ambas fuentes en
 * paralelo y mezcla; en ISBN reutiliza la caché y el single-flight del módulo
 * ISBN. El navegador nunca llega a los proveedores.
 */
export function createDiscoveryService({
  openLibrary,
  googleBooks,
  isbnService,
  library,
}: DiscoveryServiceOptions): DiscoveryService {
  async function markLibrary(results: DiscoveryResult[]): Promise<DiscoveryResult[]> {
    const isbns = results
      .map((result) => result.isbn13)
      .filter((isbn13): isbn13 is string => isbn13 !== undefined);

    if (isbns.length === 0) {
      return markAlreadyInLibrary(results, new Set<string>());
    }

    const existing = await library.findExistingIsbns(isbns);

    return markAlreadyInLibrary(results, new Set(existing));
  }

  return {
    async search(query: DiscoverySearchQuery): Promise<DiscoverySearchResponse> {
      if (query.by === 'isbn') {
        const normalized = normalizeIsbn(query.q);

        if (!normalized) {
          throw invalidIsbnError();
        }

        const lookup = await isbnService.lookup(normalized.isbn13);

        if (lookup.status === 'providers_unavailable') {
          throw providersUnavailableError();
        }

        const split = splitByProvider(lookup.records);
        const merged = sortExactIsbnFirst(
          mergeDiscoveryResults(split.openLibrary, split.googleBooks),
          normalized.isbn13,
        );
        const page = buildDiscoveryPage(merged, query.page, query.limit, {
          truncated: false,
          degraded: lookup.degraded,
        });

        return { data: await markLibrary(page.data), meta: page.meta };
      }

      const [openLibraryResult, googleBooksResult] = await Promise.allSettled([
        openLibrary.search({
          mode: query.by,
          term: query.q,
          limit: DISCOVERY_PROVIDER_POOL,
        }),
        googleBooks.search({
          mode: query.by,
          term: query.q,
          limit: DISCOVERY_PROVIDER_POOL,
        }),
      ]);
      const failures = [openLibraryResult, googleBooksResult].filter(
        (result): result is PromiseRejectedResult => result.status === 'rejected',
      );
      const unexpected = failures.find(
        (failure) => !(failure.reason instanceof ProviderError),
      );

      if (unexpected) {
        throw unexpected.reason;
      }

      if (failures.length === 2) {
        throw providersUnavailableError();
      }

      const openLibraryRecords =
        openLibraryResult.status === 'fulfilled' ? openLibraryResult.value.records : [];
      const googleBooksRecords =
        googleBooksResult.status === 'fulfilled' ? googleBooksResult.value.records : [];
      const truncated =
        (openLibraryResult.status === 'fulfilled' &&
          openLibraryResult.value.total > DISCOVERY_PROVIDER_POOL) ||
        (googleBooksResult.status === 'fulfilled' &&
          googleBooksResult.value.total > DISCOVERY_PROVIDER_POOL);
      const merged = mergeDiscoveryResults(
        openLibraryRecords.map(toSourceRecord),
        googleBooksRecords.map(toSourceRecord),
      );
      const page = buildDiscoveryPage(merged, query.page, query.limit, {
        truncated,
        degraded: failures.length === 1,
      });

      return { data: await markLibrary(page.data), meta: page.meta };
    },
  };
}
