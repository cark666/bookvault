import {
  classifyRecord,
  normalizeIsbn,
  rankCandidates,
  type CandidateInput,
  type IsbnValidateRequest,
  type IsbnValidateResponse,
} from '@bookvault/shared';

import { AppError } from '../../shared/errors.js';
import type { IsbnLookupSource } from './isbn.model.js';
import type { IsbnCache } from './isbn.repository.js';
import {
  ProviderError,
  type IsbnProvider,
  type ProviderName,
  type ProviderRecord,
} from './providers/provider.js';

export type IsbnValidationResult =
  IsbnValidateResponse | { status: 'invalid_isbn' } | { status: 'providers_unavailable' };

export type IsbnLookupResult =
  | { status: 'found'; records: ProviderRecord[]; degraded: boolean }
  | { status: 'not_found'; records: []; degraded: boolean }
  | { status: 'providers_unavailable' };

export interface IsbnValidationService {
  validate(request: IsbnValidateRequest): Promise<IsbnValidationResult>;
  lookup(isbn13: string): Promise<IsbnLookupResult>;
}

export interface IsbnValidationOptions {
  cache: IsbnCache;
  openLibrary: IsbnProvider;
  googleBooks: IsbnProvider;
  now?: () => Date;
}

interface ProviderSnapshot {
  records: ProviderRecord[];
  raw: Partial<Record<ProviderName, unknown>>;
  sources: ProviderName[];
  degraded: boolean;
}

/**
 * Error interno para distinguir "ningún proveedor respondió" de un fallo
 * inesperado. Nunca sale del service.
 */
class ProvidersUnavailableError extends Error {
  constructor() {
    super('Ningún proveedor completó la consulta');
    this.name = 'ProvidersUnavailableError';
  }
}

function lookupSource(sources: ProviderName[]): IsbnLookupSource {
  if (sources.includes('open_library') && sources.includes('google_books')) {
    return 'both';
  }

  return sources.includes('google_books') ? 'google_books' : 'open_library';
}

function toCandidate(record: ProviderRecord): CandidateInput {
  return {
    provider: record.provider,
    ...(record.isbn13 ? { isbn13: record.isbn13 } : {}),
    title: record.title,
    authors: [...record.authors],
    ...(record.publishedYear !== undefined ? { publishedYear: record.publishedYear } : {}),
    ...(record.publisher ? { publisher: record.publisher } : {}),
    ...(record.coverUrl ? { coverUrl: record.coverUrl } : {}),
  };
}

/**
 * Construye la respuesta con los datos actuales del formulario. Los candidatos
 * son las demás ediciones: el registro exacto ya viaja como `registryTitle`.
 */
function buildResponse(
  request: IsbnValidateRequest,
  isbn13: string,
  records: ProviderRecord[],
  checkedAt: Date,
): IsbnValidateResponse {
  const exactIndex = records.findIndex((record) => record.isbn13 === isbn13);
  const subject = {
    isbn13,
    title: request.title,
    authors: request.authors,
    ...(request.publishedYear !== undefined ? { publishedYear: request.publishedYear } : {}),
    ...(request.publisher ? { publisher: request.publisher } : {}),
  };
  const candidates = rankCandidates(
    subject,
    records.filter((_, index) => index !== exactIndex).map((record) => toCandidate(record)),
  );
  const checkedAtIso = checkedAt.toISOString();
  const exact = exactIndex >= 0 ? records[exactIndex] : undefined;

  if (!exact) {
    return {
      status: 'not_found',
      isbn13,
      candidates,
      checkedAt: checkedAtIso,
    };
  }

  const classification = classifyRecord(
    {
      title: request.title,
      authors: request.authors,
      ...(request.publishedYear !== undefined ? { publishedYear: request.publishedYear } : {}),
      ...(request.publisher ? { publisher: request.publisher } : {}),
    },
    {
      title: exact.title,
      authors: exact.authors,
      ...(exact.publishedYear !== undefined ? { publishedYear: exact.publishedYear } : {}),
      ...(exact.publisher ? { publisher: exact.publisher } : {}),
    },
  );

  return {
    status: classification.status,
    isbn13,
    registryTitle: exact.title,
    registryAuthors: [...exact.authors],
    ...(exact.synopsis ? { registrySynopsis: exact.synopsis } : {}),
    differences: classification.differences,
    candidates,
    checkedAt: checkedAtIso,
  };
}

/**
 * Service de validación: caché vigente, Open Library como fuente principal y
 * Google Books como respaldo. Los proveedores se consultan de forma secuencial
 * y un único vuelo se comparte entre peticiones simultáneas.
 */
export function createIsbnValidationService({
  cache,
  openLibrary,
  googleBooks,
  now = () => new Date(),
}: IsbnValidationOptions): IsbnValidationService {
  const inFlight = new Map<string, Promise<ProviderSnapshot>>();

  async function consultProviders(isbn13: string): Promise<ProviderSnapshot> {
    const records: ProviderRecord[] = [];
    const raw: Partial<Record<ProviderName, unknown>> = {};
    const sources: ProviderName[] = [];
    let openLibraryExact = false;
    let degraded = false;

    try {
      const result = await openLibrary.lookup(isbn13);

      sources.push('open_library');
      records.push(...result.records);
      raw.open_library = result.raw;
      openLibraryExact = result.records.some((record) => record.isbn13 === isbn13);
    } catch (error) {
      if (!(error instanceof ProviderError)) {
        throw error;
      }

      degraded = true;
    }

    if (!openLibraryExact) {
      try {
        const result = await googleBooks.lookup(isbn13);

        sources.push('google_books');
        records.push(...result.records);
        raw.google_books = result.raw;
      } catch (error) {
        if (!(error instanceof ProviderError)) {
          throw error;
        }

        degraded = true;
      }
    }

    if (sources.length === 0) {
      throw new ProvidersUnavailableError();
    }

    return { records, raw, sources, degraded };
  }

  /**
   * Single-flight por `isbn13`: las peticiones simultáneas comparten la misma
   * consulta y la caché se escribe una sola vez. La comprobación de caché se
   * repite dentro del vuelo para no duplicar llamadas si otra petición acaba de
   * guardar el resultado.
   */
  function loadRecords(isbn13: string): Promise<ProviderSnapshot> {
    const running = inFlight.get(isbn13);

    if (running) {
      return running;
    }

    const promise = (async () => {
      try {
        const cached = await cache.findFresh(isbn13, now());

        if (cached) {
          return {
            records: cached.records,
            raw: {},
            sources: [],
            degraded: false,
          };
        }

        const snapshot = await consultProviders(isbn13);

        // Un resultado con una fuente caída es parcial: no se cachea para no
        // repetir un "no encontrado" que quizá solo dependa de esa caída.
        if (!snapshot.degraded) {
          await cache.save({
            isbn13,
            source: lookupSource(snapshot.sources),
            records: snapshot.records,
            rawPayload: JSON.stringify(snapshot.raw),
            fetchedAt: now(),
          });
        }

        return snapshot;
      } finally {
        inFlight.delete(isbn13);
      }
    })();

    inFlight.set(isbn13, promise);

    return promise;
  }

  return {
    async validate(request: IsbnValidateRequest): Promise<IsbnValidationResult> {
      if (!request.isbn) {
        if (!request.noIsbnReason) {
          throw new AppError(
            'validation_error',
            400,
            'El motivo es obligatorio cuando no hay ISBN',
          );
        }

        return {
          status: 'no_isbn',
          isSelfPublished: true,
          noIsbnReason: request.noIsbnReason,
        };
      }

      const normalized = normalizeIsbn(request.isbn);

      if (!normalized) {
        return { status: 'invalid_isbn' };
      }

      const { isbn13 } = normalized;
      const checkedAt = now();
      const cached = await cache.findFresh(isbn13, checkedAt);

      if (cached) {
        return buildResponse(request, isbn13, cached.records, checkedAt);
      }

      let snapshot: ProviderSnapshot;

      try {
        snapshot = await loadRecords(isbn13);
      } catch (error) {
        if (error instanceof ProvidersUnavailableError) {
          return { status: 'providers_unavailable' };
        }

        throw error;
      }

      return buildResponse(request, isbn13, snapshot.records, now());
    },

    async lookup(isbn13: string): Promise<IsbnLookupResult> {
      try {
        const snapshot = await loadRecords(isbn13);
        const { records, degraded } = snapshot;

        return records.length > 0
          ? { status: 'found', records, degraded }
          : { status: 'not_found', records: [], degraded };
      } catch (error) {
        if (error instanceof ProvidersUnavailableError) {
          return { status: 'providers_unavailable' };
        }

        throw error;
      }
    },
  };
}
