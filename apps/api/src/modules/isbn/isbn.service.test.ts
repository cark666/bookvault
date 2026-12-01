import type { IsbnValidateRequest } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import { AppError } from '../../shared/errors.js';
import type { CachedIsbnLookup, IsbnCache, SaveIsbnLookupInput } from './isbn.repository.js';
import { createIsbnValidationService, type IsbnValidationResult } from './isbn.service.js';
import {
  ProviderError,
  type IsbnProvider,
  type ProviderName,
  type ProviderRecord,
  type ProviderResult,
} from './providers/provider.js';

const isbn13 = '9780306406157';
const otherIsbn13 = '9780306406114';
const now = new Date('2026-11-30T12:00:00.000Z');

const exactRecord: ProviderRecord = {
  provider: 'open_library',
  isbn13,
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  publishedYear: 1980,
  publisher: 'Bompiani',
};

const otherEdition: ProviderRecord = {
  provider: 'google_books',
  isbn13: otherIsbn13,
  title: 'El nombre de la rosa (edición especial)',
  authors: ['Umberto Eco'],
  publishedYear: 2010,
  publisher: 'Otra editorial',
};

const request: IsbnValidateRequest = {
  isbn: '0-306-40615-2',
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  publishedYear: 1980,
  publisher: 'Bompiani',
};

class FakeProvider implements IsbnProvider {
  readonly calls: string[] = [];

  constructor(
    readonly name: ProviderName,
    private readonly handler: (isbn13: string) => Promise<ProviderResult>,
  ) {}

  async lookup(isbn13ToLookup: string): Promise<ProviderResult> {
    this.calls.push(isbn13ToLookup);

    return this.handler(isbn13ToLookup);
  }
}

class FakeCache implements IsbnCache {
  readonly finds: Array<{ isbn13: string; now: Date }> = [];
  readonly saved: SaveIsbnLookupInput[] = [];

  constructor(private readonly entry: CachedIsbnLookup | null = null) {}

  async findFresh(isbn13ToFind: string, current: Date): Promise<CachedIsbnLookup | null> {
    this.finds.push({ isbn13: isbn13ToFind, now: current });

    return this.entry;
  }

  async save(input: SaveIsbnLookupInput): Promise<void> {
    this.saved.push(input);
  }
}

function providerResult(
  provider: ProviderName,
  records: ProviderRecord[],
  raw: unknown = { ok: true },
): ProviderResult {
  return { provider, records, raw };
}

function successfulProvider(name: ProviderName, records: ProviderRecord[]): FakeProvider {
  return new FakeProvider(name, async () => providerResult(name, records));
}

function failingProvider(name: ProviderName): FakeProvider {
  return new FakeProvider(name, async () => {
    throw new ProviderError(name, 'http', 'El proveedor respondió con 503', 503);
  });
}

function serviceWith(cache: FakeCache, openLibrary: FakeProvider, googleBooks: FakeProvider) {
  return createIsbnValidationService({ cache, openLibrary, googleBooks, now: () => now });
}

function expectNotFound(result: IsbnValidationResult) {
  expect(result.status).toBe('not_found');

  if (result.status !== 'not_found') {
    throw new Error('Se esperaba not_found');
  }

  return result;
}

describe('service de validación ISBN', () => {
  it('devuelve no_isbn con el motivo elegido sin consultar proveedores', async () => {
    const cache = new FakeCache();
    const openLibrary = successfulProvider('open_library', [exactRecord]);
    const googleBooks = successfulProvider('google_books', []);
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.validate({
      title: 'Libro casero',
      authors: [],
      noIsbnReason: 'self_published',
    });

    expect(result).toEqual({
      status: 'no_isbn',
      isSelfPublished: true,
      noIsbnReason: 'self_published',
    });
    expect(openLibrary.calls).toEqual([]);
    expect(googleBooks.calls).toEqual([]);
    expect(cache.finds).toEqual([]);
    expect(cache.saved).toEqual([]);
  });

  it('rechaza un libro sin ISBN sin motivo', async () => {
    const service = serviceWith(
      new FakeCache(),
      successfulProvider('open_library', []),
      successfulProvider('google_books', []),
    );

    await expect(service.validate({ title: 'Sin motivo', authors: [] })).rejects.toBeInstanceOf(
      AppError,
    );
  });

  it('devuelve invalid_isbn sin consultar ni guardar en caché', async () => {
    const cache = new FakeCache();
    const openLibrary = successfulProvider('open_library', [exactRecord]);
    const googleBooks = successfulProvider('google_books', []);
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.validate({ ...request, isbn: '9780306406158' });

    expect(result).toEqual({ status: 'invalid_isbn' });
    expect(openLibrary.calls).toEqual([]);
    expect(googleBooks.calls).toEqual([]);
    expect(cache.finds).toEqual([]);
    expect(cache.saved).toEqual([]);
  });

  it('usa la caché vigente sin llamar a proveedores y devuelve verified', async () => {
    const cache = new FakeCache({
      isbn13,
      source: 'open_library',
      records: [exactRecord],
      rawPayload: '{}',
      fetchedAt: new Date('2026-11-29T12:00:00.000Z'),
    });
    const openLibrary = failingProvider('open_library');
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.validate(request);

    expect(result).toMatchObject({
      status: 'verified',
      isbn13,
      registryTitle: 'El nombre de la rosa',
      registryAuthors: ['Umberto Eco'],
      differences: [],
      checkedAt: now.toISOString(),
    });
    expect(openLibrary.calls).toEqual([]);
    expect(googleBooks.calls).toEqual([]);
    expect(cache.saved).toEqual([]);
  });

  it('propaga la sinopsis del registro en verified y mismatch', async () => {
    const recordWithSynopsis = {
      ...exactRecord,
      synopsis: 'Un monasterio y un crimen.',
    };
    const cache = new FakeCache({
      isbn13,
      source: 'open_library',
      records: [recordWithSynopsis],
      rawPayload: '{}',
      fetchedAt: new Date('2026-11-29T12:00:00.000Z'),
    });
    const service = serviceWith(
      cache,
      failingProvider('open_library'),
      failingProvider('google_books'),
    );

    expect(await service.validate(request)).toMatchObject({
      status: 'verified',
      registrySynopsis: 'Un monasterio y un crimen.',
    });

    expect(
      await service.validate({ ...request, title: 'Un libro completamente distinto' }),
    ).toMatchObject({
      status: 'mismatch',
      registrySynopsis: 'Un monasterio y un crimen.',
    });
  });

  it('recalcula mismatch con el título actual aunque la caché sea vigente', async () => {
    const cache = new FakeCache({
      isbn13,
      source: 'open_library',
      records: [exactRecord],
      rawPayload: '{}',
      fetchedAt: new Date('2026-11-29T12:00:00.000Z'),
    });
    const service = serviceWith(
      cache,
      failingProvider('open_library'),
      failingProvider('google_books'),
    );

    const result = await service.validate({
      ...request,
      title: 'Un libro completamente distinto',
    });

    expect(result.status).toBe('mismatch');

    if (result.status !== 'mismatch') {
      throw new Error('Se esperaba mismatch');
    }

    expect(result.differences).toEqual([
      {
        field: 'title',
        submitted: 'Un libro completamente distinto',
        registry: 'El nombre de la rosa',
      },
    ]);
  });

  it('consulta proveedores con la caché vencida y guarda el resultado', async () => {
    const cache = new FakeCache(null);
    const openLibrary = successfulProvider('open_library', [exactRecord]);
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.validate(request);

    expect(result.status).toBe('verified');
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(cache.saved).toHaveLength(1);
    expect(cache.saved[0]).toMatchObject({
      isbn13,
      source: 'open_library',
      records: [exactRecord],
      fetchedAt: now,
    });
  });

  it('no consulta Google Books si Open Library devuelve el ISBN exacto', async () => {
    const cache = new FakeCache();
    const openLibrary = successfulProvider('open_library', [exactRecord]);
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.validate(request);

    expect(result.status).toBe('verified');
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([]);
    expect(cache.saved).toHaveLength(1);
    expect(cache.saved[0]?.source).toBe('open_library');
  });

  it('usa Google Books como respaldo si Open Library no tiene el registro exacto', async () => {
    const cache = new FakeCache();
    const openLibrary = successfulProvider('open_library', [otherEdition]);
    const googleBooks = successfulProvider('google_books', [
      { ...exactRecord, provider: 'google_books' },
    ]);
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.validate(request);

    expect(result.status).toBe('verified');

    if (result.status !== 'verified') {
      throw new Error('Se esperaba verified');
    }

    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([isbn13]);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]?.isbn13).toBe(otherIsbn13);
    expect(cache.saved[0]).toMatchObject({
      source: 'both',
      records: [otherEdition, { ...exactRecord, provider: 'google_books' }],
    });
  });

  it('devuelve not_found si Open Library cae y Google Books no tiene el registro, sin cachear', async () => {
    const cache = new FakeCache();
    const openLibrary = failingProvider('open_library');
    const googleBooks = successfulProvider('google_books', [otherEdition]);
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = expectNotFound(await service.validate(request));

    expect(result.isbn13).toBe(isbn13);
    expect(result.candidates).toHaveLength(1);
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([isbn13]);
    expect(cache.saved).toEqual([]);
  });

  it('devuelve not_found en un resultado mixto y no cachea si una fuente cae', async () => {
    const cache = new FakeCache();
    const openLibrary = successfulProvider('open_library', [otherEdition]);
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = expectNotFound(await service.validate(request));

    expect(result.candidates).toHaveLength(1);
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([isbn13]);
    expect(cache.saved).toEqual([]);
  });

  it('devuelve providers_unavailable y no guarda si ambos proveedores fallan', async () => {
    const cache = new FakeCache();
    const openLibrary = failingProvider('open_library');
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.validate(request);

    expect(result).toEqual({ status: 'providers_unavailable' });
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([isbn13]);
    expect(cache.saved).toEqual([]);
  });

  it('limita a cinco los candidatos ordenados por puntuación', async () => {
    const cache = new FakeCache();
    const editions = Array.from({ length: 8 }, (_, index) => ({
      provider: 'google_books' as const,
      isbn13: `97803064061${String(index).padStart(2, '0')}`,
      title: `Edición ${index}`,
      authors: ['Umberto Eco'],
    }));
    const openLibrary = successfulProvider('open_library', []);
    const googleBooks = successfulProvider('google_books', editions);
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = expectNotFound(await service.validate(request));

    expect(result.candidates).toHaveLength(5);

    const scores = result.candidates.map((candidate) => candidate.score);

    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(cache.saved[0]?.records).toHaveLength(8);
  });

  it('comparte una sola consulta a proveedores para peticiones simultáneas', async () => {
    const cache = new FakeCache();
    let release: ((result: ProviderResult) => void) | undefined;
    const pending = new Promise<ProviderResult>((resolve) => {
      release = resolve;
    });
    const openLibrary = new FakeProvider('open_library', () => pending);
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const first = service.validate(request);
    const second = service.validate(request);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(openLibrary.calls).toEqual([isbn13]);

    release?.(providerResult('open_library', [exactRecord]));

    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult.status).toBe('verified');
    expect(secondResult.status).toBe('verified');
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(cache.saved).toHaveLength(1);
  });
});

describe('lookup de ISBN', () => {
  it('devuelve los registros de la caché sin llamar a proveedores', async () => {
    const cache = new FakeCache({
      isbn13,
      source: 'open_library',
      records: [exactRecord],
      rawPayload: '{}',
      fetchedAt: new Date('2026-11-29T12:00:00.000Z'),
    });
    const openLibrary = failingProvider('open_library');
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.lookup(isbn13);

    expect(result).toEqual({ status: 'found', records: [exactRecord], degraded: false });
    expect(openLibrary.calls).toEqual([]);
    expect(googleBooks.calls).toEqual([]);
    expect(cache.saved).toEqual([]);
  });

  it('consulta proveedores y guarda en caché cuando no hay entrada', async () => {
    const cache = new FakeCache();
    const openLibrary = successfulProvider('open_library', [exactRecord]);
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.lookup(isbn13);

    expect(result).toEqual({ status: 'found', records: [exactRecord], degraded: false });
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([]);
    expect(cache.saved).toHaveLength(1);
    expect(cache.saved[0]).toMatchObject({ isbn13, records: [exactRecord], fetchedAt: now });
  });

  it('devuelve not_found si la caché no tiene registros', async () => {
    const cache = new FakeCache({
      isbn13,
      source: 'open_library',
      records: [],
      rawPayload: '{}',
      fetchedAt: new Date('2026-11-29T12:00:00.000Z'),
    });
    const service = serviceWith(
      cache,
      failingProvider('open_library'),
      failingProvider('google_books'),
    );

    expect(await service.lookup(isbn13)).toEqual({
      status: 'not_found',
      records: [],
      degraded: false,
    });
  });

  it('devuelve not_found si los proveedores responden sin registros', async () => {
    const cache = new FakeCache();
    const service = serviceWith(
      cache,
      successfulProvider('open_library', []),
      successfulProvider('google_books', []),
    );

    expect(await service.lookup(isbn13)).toEqual({
      status: 'not_found',
      records: [],
      degraded: false,
    });
    expect(cache.saved).toHaveLength(1);
    expect(cache.saved[0]?.records).toEqual([]);
  });

  it('marca degradado si Open Library cae y Google Books responde con registros', async () => {
    const cache = new FakeCache();
    const openLibrary = failingProvider('open_library');
    const googleBooks = successfulProvider('google_books', [
      { ...exactRecord, provider: 'google_books' },
    ]);
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.lookup(isbn13);

    expect(result).toMatchObject({ status: 'found', degraded: true });
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([isbn13]);
    expect(cache.saved).toEqual([]);
  });

  it('marca degradado si una fuente responde sin registros y la otra cae', async () => {
    const cache = new FakeCache();
    const openLibrary = successfulProvider('open_library', []);
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    const result = await service.lookup(isbn13);

    expect(result).toEqual({ status: 'not_found', records: [], degraded: true });
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([isbn13]);
    expect(cache.saved).toEqual([]);
  });

  it('devuelve providers_unavailable si ambos proveedores fallan y no guarda', async () => {
    const cache = new FakeCache();
    const openLibrary = failingProvider('open_library');
    const googleBooks = failingProvider('google_books');
    const service = serviceWith(cache, openLibrary, googleBooks);

    expect(await service.lookup(isbn13)).toEqual({ status: 'providers_unavailable' });
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(googleBooks.calls).toEqual([isbn13]);
    expect(cache.saved).toEqual([]);
  });

  it('propaga un error inesperado de proveedor', async () => {
    const cache = new FakeCache();
    const openLibrary = new FakeProvider('open_library', async () => {
      throw new Error('fallo inesperado');
    });
    const service = serviceWith(cache, openLibrary, failingProvider('google_books'));

    await expect(service.lookup(isbn13)).rejects.toThrow('fallo inesperado');
  });

  it('comparte una sola consulta a proveedores para lookups simultáneos', async () => {
    const cache = new FakeCache();
    let release: ((result: ProviderResult) => void) | undefined;
    const pending = new Promise<ProviderResult>((resolve) => {
      release = resolve;
    });
    const openLibrary = new FakeProvider('open_library', () => pending);
    const service = serviceWith(cache, openLibrary, failingProvider('google_books'));

    const first = service.lookup(isbn13);
    const second = service.lookup(isbn13);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(openLibrary.calls).toEqual([isbn13]);

    release?.(providerResult('open_library', [exactRecord]));

    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult).toEqual({ status: 'found', records: [exactRecord], degraded: false });
    expect(secondResult).toEqual({ status: 'found', records: [exactRecord], degraded: false });
    expect(openLibrary.calls).toEqual([isbn13]);
    expect(cache.saved).toHaveLength(1);
  });
});
