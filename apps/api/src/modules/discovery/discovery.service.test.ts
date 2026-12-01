import {
  DISCOVERY_PAGE_DEFAULT,
  DISCOVERY_PROVIDER_POOL,
  type DiscoverySearchQuery,
} from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import type { IsbnLookupResult } from '../isbn/isbn.service.js';
import {
  ProviderError,
  type CatalogSearchProvider,
  type ProviderName,
  type ProviderRecord,
  type ProviderSearchQuery,
  type ProviderSearchResult,
} from '../isbn/providers/provider.js';
import {
  createDiscoveryService,
  type LibraryIsbnLookup,
} from './discovery.service.js';

class FakeProvider implements CatalogSearchProvider {
  readonly calls: ProviderSearchQuery[] = [];

  constructor(
    readonly name: ProviderName,
    private readonly handler: (query: ProviderSearchQuery) => Promise<ProviderSearchResult>,
  ) {}

  async search(query: ProviderSearchQuery): Promise<ProviderSearchResult> {
    this.calls.push(query);

    return this.handler(query);
  }
}

class FakeIsbnService {
  readonly calls: string[] = [];
  result: IsbnLookupResult = { status: 'not_found', records: [], degraded: false };

  async lookup(isbn13: string): Promise<IsbnLookupResult> {
    this.calls.push(isbn13);

    return this.result;
  }
}

class FakeLibrary implements LibraryIsbnLookup {
  readonly calls: string[][] = [];
  existing: string[] = [];

  async findExistingIsbns(isbns: string[]): Promise<string[]> {
    this.calls.push([...isbns]);

    return this.existing.filter((isbn13) => isbns.includes(isbn13));
  }
}

function providerResult(
  provider: ProviderName,
  records: ProviderRecord[],
  total = records.length,
): ProviderSearchResult {
  return { provider, records, total };
}

function successProvider(
  provider: ProviderName,
  records: ProviderRecord[],
  total = records.length,
): FakeProvider {
  return new FakeProvider(provider, async () => providerResult(provider, records, total));
}

function failingProvider(provider: ProviderName): FakeProvider {
  return new FakeProvider(provider, async () => {
    throw new ProviderError(provider, 'http', 'El proveedor respondió con 503', 503);
  });
}

function record(
  provider: ProviderName,
  overrides: Partial<ProviderRecord> = {},
): ProviderRecord {
  return {
    provider,
    title: 'El nombre de la rosa',
    authors: ['Umberto Eco'],
    ...overrides,
  };
}

function query(overrides: Partial<DiscoverySearchQuery> = {}): DiscoverySearchQuery {
  return {
    q: 'el nombre de la rosa',
    by: 'title',
    page: 1,
    limit: DISCOVERY_PAGE_DEFAULT,
    ...overrides,
  };
}

function serviceWith(
  openLibrary: CatalogSearchProvider,
  googleBooks: CatalogSearchProvider,
  isbnService = new FakeIsbnService(),
  library = new FakeLibrary(),
) {
  const service = createDiscoveryService({
    openLibrary,
    googleBooks,
    isbnService,
    library,
  });

  return { service, isbnService, library };
}

describe('service de descubrimiento', () => {
  it('consulta ambas fuentes por título, mezcla y marca los ISBN existentes', async () => {
    const openLibrary = successProvider('open_library', [
      record('open_library', { title: 'Uno', isbn13: '9780306406157' }),
      record('open_library', { title: 'Dos', isbn13: '9780306406119' }),
    ]);
    const googleBooks = successProvider('google_books', [
      record('google_books', { title: 'Uno', isbn13: '9780306406157' }),
      record('google_books', { title: 'Tres', isbn13: '9780306406127' }),
    ]);
    const library = new FakeLibrary();
    library.existing = ['9780306406119'];
    const { service } = serviceWith(openLibrary, googleBooks, new FakeIsbnService(), library);

    const result = await service.search(query());

    expect(openLibrary.calls).toEqual([
      { mode: 'title', term: 'el nombre de la rosa', limit: DISCOVERY_PROVIDER_POOL },
    ]);
    expect(googleBooks.calls).toEqual([
      { mode: 'title', term: 'el nombre de la rosa', limit: DISCOVERY_PROVIDER_POOL },
    ]);
    expect(result.meta).toEqual({
      page: 1,
      limit: 10,
      total: 3,
      totalPages: 1,
      truncated: false,
      degraded: false,
    });
    expect(result.data.map((item) => item.title)).toEqual(['Uno', 'Dos', 'Tres']);
    expect(result.data[0]?.providers).toEqual(['open_library', 'google_books']);
    expect(result.data[1]?.alreadyInLibrary).toBe(true);
    expect(library.calls).toEqual([
      ['9780306406157', '9780306406119', '9780306406127'],
    ]);
  });

  it('pasa el modo autoría a las dos fuentes', async () => {
    const openLibrary = successProvider('open_library', []);
    const googleBooks = successProvider('google_books', []);
    const { service } = serviceWith(openLibrary, googleBooks);

    await service.search(query({ by: 'author', q: 'umberto eco' }));

    expect(openLibrary.calls[0]).toMatchObject({ mode: 'author', term: 'umberto eco' });
    expect(googleBooks.calls[0]).toMatchObject({ mode: 'author', term: 'umberto eco' });
  });

  it('devuelve los resultados de la fuente que responde y marca degradado si la otra cae', async () => {
    const openLibrary = failingProvider('open_library');
    const googleBooks = successProvider('google_books', [
      record('google_books', { title: 'Disponible', isbn13: '9780306406157' }),
    ]);
    const { service } = serviceWith(openLibrary, googleBooks);

    const result = await service.search(query());

    expect(result.meta.degraded).toBe(true);
    expect(result.meta.truncated).toBe(false);
    expect(result.data).toHaveLength(1);
    expect(result.data[0]?.title).toBe('Disponible');
  });

  it('responde providers_unavailable si ambas fuentes caen', async () => {
    const { service } = serviceWith(failingProvider('open_library'), failingProvider('google_books'));

    await expect(service.search(query())).rejects.toMatchObject({
      code: 'providers_unavailable',
      statusCode: 503,
    });
  });

  it('propaga un error inesperado de una fuente', async () => {
    const openLibrary = new FakeProvider('open_library', async () => {
      throw new Error('fallo inesperado');
    });
    const { service } = serviceWith(openLibrary, failingProvider('google_books'));

    await expect(service.search(query())).rejects.toThrow('fallo inesperado');
  });

  it('marca truncated cuando una fuente tiene más resultados que la ventana', async () => {
    const openLibrary = successProvider(
      'open_library',
      [record('open_library', { title: 'Uno' })],
      DISCOVERY_PROVIDER_POOL + 1,
    );
    const googleBooks = successProvider('google_books', []);
    const { service } = serviceWith(openLibrary, googleBooks);

    const result = await service.search(query());

    expect(result.meta.truncated).toBe(true);
    expect(result.meta.degraded).toBe(false);
  });

  it('corrige una página fuera de rango a la última del conjunto mezclado', async () => {
    const openLibrary = successProvider('open_library', [
      record('open_library', { title: 'Uno', isbn13: '9780306406157' }),
      record('open_library', { title: 'Dos', isbn13: '9780306406119' }),
    ]);
    const googleBooks = successProvider('google_books', [
      record('google_books', { title: 'Tres', isbn13: '9780306406127' }),
    ]);
    const { service } = serviceWith(openLibrary, googleBooks);

    const result = await service.search(query({ page: 9, limit: 2 }));

    expect(result.meta.page).toBe(2);
    expect(result.data).toHaveLength(1);
    expect(result.data[0]?.title).toBe('Dos');
  });

  it('en modo ISBN normaliza, usa lookup, pone el exacto primero y no busca por texto', async () => {
    const openLibrary = successProvider('open_library', []);
    const googleBooks = successProvider('google_books', []);
    const isbnService = new FakeIsbnService();
    isbnService.result = {
      status: 'found',
      records: [
        record('google_books', { title: 'Otra edición', isbn13: '9780306406119' }),
        record('open_library', { title: 'El nombre de la rosa', isbn13: '9780306406157' }),
      ],
      degraded: false,
    };
    const library = new FakeLibrary();
    library.existing = ['9780306406157'];
    const { service } = serviceWith(openLibrary, googleBooks, isbnService, library);

    const result = await service.search(query({ by: 'isbn', q: '0-306-40615-2' }));

    expect(isbnService.calls).toEqual(['9780306406157']);
    expect(openLibrary.calls).toEqual([]);
    expect(googleBooks.calls).toEqual([]);
    expect(result.data[0]?.title).toBe('El nombre de la rosa');
    expect(result.data[0]?.alreadyInLibrary).toBe(true);
    expect(result.meta).toEqual({
      page: 1,
      limit: 10,
      total: 2,
      totalPages: 1,
      truncated: false,
      degraded: false,
    });
  });

  it('propaga el degradado del lookup de ISBN', async () => {
    const isbnService = new FakeIsbnService();
    isbnService.result = {
      status: 'found',
      records: [record('open_library', { title: 'Uno', isbn13: '9780306406157' })],
      degraded: true,
    };
    const { service } = serviceWith(
      successProvider('open_library', []),
      successProvider('google_books', []),
      isbnService,
    );

    const result = await service.search(query({ by: 'isbn', q: '9780306406157' }));

    expect(result.meta.degraded).toBe(true);
  });

  it('rechaza un ISBN inválido sin consultar la caché ni las fuentes', async () => {
    const openLibrary = successProvider('open_library', []);
    const googleBooks = successProvider('google_books', []);
    const isbnService = new FakeIsbnService();
    const { service } = serviceWith(openLibrary, googleBooks, isbnService);

    await expect(service.search(query({ by: 'isbn', q: '9780306406158' }))).rejects.toMatchObject({
      code: 'invalid_isbn',
      statusCode: 400,
    });
    expect(isbnService.calls).toEqual([]);
    expect(openLibrary.calls).toEqual([]);
    expect(googleBooks.calls).toEqual([]);
  });

  it('devuelve providers_unavailable si lookup no puede consultar los proveedores', async () => {
    const isbnService = new FakeIsbnService();
    isbnService.result = { status: 'providers_unavailable' };
    const { service } = serviceWith(
      successProvider('open_library', []),
      successProvider('google_books', []),
      isbnService,
    );

    await expect(service.search(query({ by: 'isbn', q: '9780306406157' }))).rejects.toMatchObject({
      code: 'providers_unavailable',
      statusCode: 503,
    });
  });

  it('devuelve una página vacía si el ISBN no tiene registros', async () => {
    const isbnService = new FakeIsbnService();
    isbnService.result = { status: 'not_found', records: [], degraded: false };
    const { service } = serviceWith(
      successProvider('open_library', []),
      successProvider('google_books', []),
      isbnService,
    );

    const result = await service.search(query({ by: 'isbn', q: '9780306406157' }));

    expect(result.data).toEqual([]);
    expect(result.meta).toMatchObject({ page: 1, total: 0, totalPages: 0 });
  });

  it('no consulta la biblioteca si la página no tiene ISBN', async () => {
    const openLibrary = successProvider('open_library', [
      record('open_library', { title: 'Sin ISBN', isbn13: undefined }),
    ]);
    const googleBooks = successProvider('google_books', []);
    const library = new FakeLibrary();
    const { service } = serviceWith(openLibrary, googleBooks, new FakeIsbnService(), library);

    const result = await service.search(query());

    expect(result.data).toHaveLength(1);
    expect(result.data[0]?.alreadyInLibrary).toBe(false);
    expect(library.calls).toEqual([]);
  });
});
