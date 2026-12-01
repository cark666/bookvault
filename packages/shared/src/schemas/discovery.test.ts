import { describe, expect, it } from 'vitest';

import {
  DISCOVERY_MAX_QUERY_LENGTH,
  DISCOVERY_PAGE_DEFAULT,
  DISCOVERY_PAGE_MAX,
  DISCOVERY_PROVIDER_POOL,
  DISCOVERY_RATE_LIMIT_MAX,
  DISCOVERY_SEARCH_MODES,
} from '../constants/discovery.js';
import { ISBN_MAX_INPUT_LENGTH } from '../constants/isbn.js';
import {
  discoveryResultSchema,
  discoverySearchQuerySchema,
  discoverySearchResponseSchema,
} from './discovery.js';

const result = {
  providers: ['open_library'],
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  isbn13: '9780306406157',
  publishedYear: 1980,
  publisher: 'Bompiani',
  coverUrl: 'https://example.com/cover.jpg',
  alreadyInLibrary: false,
};

const meta = {
  page: 1,
  limit: 10,
  total: 1,
  totalPages: 1,
  truncated: false,
  degraded: false,
};

describe('constantes de descubrimiento', () => {
  it('fija los modos, la página, la ventana y el rate limit', () => {
    expect(DISCOVERY_SEARCH_MODES).toEqual(['title', 'author', 'isbn']);
    expect(DISCOVERY_PAGE_DEFAULT).toBe(10);
    expect(DISCOVERY_PAGE_MAX).toBe(40);
    expect(DISCOVERY_PROVIDER_POOL).toBe(40);
    expect(DISCOVERY_RATE_LIMIT_MAX).toBe(10);
    expect(DISCOVERY_MAX_QUERY_LENGTH).toBe(100);
  });
});

describe('discoverySearchQuerySchema', () => {
  it('aplica modo, página y límite por defecto y recorta el texto', () => {
    expect(discoverySearchQuerySchema.parse({ q: '  Eco  ' })).toEqual({
      q: 'Eco',
      by: 'title',
      page: 1,
      limit: 10,
    });
  });

  it('convierte la página y el límite y acepta los tres modos', () => {
    expect(
      discoverySearchQuerySchema.parse({
        q: '9780306406157',
        by: 'isbn',
        page: '2',
        limit: '20',
      }),
    ).toEqual({
      q: '9780306406157',
      by: 'isbn',
      page: 2,
      limit: 20,
    });

    expect(discoverySearchQuerySchema.parse({ q: 'Eco', by: 'author' }).by).toBe('author');
  });

  it('rechaza textos vacíos, largos, modos y páginas fuera de rango', () => {
    expect(discoverySearchQuerySchema.safeParse({ q: '   ' }).success).toBe(false);
    expect(discoverySearchQuerySchema.safeParse({ q: 'x'.repeat(101) }).success).toBe(false);
    expect(discoverySearchQuerySchema.safeParse({ q: 'Eco', by: 'publisher' }).success).toBe(
      false,
    );
    expect(discoverySearchQuerySchema.safeParse({ q: 'Eco', page: '0' }).success).toBe(false);
    expect(discoverySearchQuerySchema.safeParse({ q: 'Eco', limit: '41' }).success).toBe(false);
    expect(discoverySearchQuerySchema.safeParse({ q: 'Eco', extra: '1' }).success).toBe(false);
  });

  it('limita el ISBN al máximo de entrada y no el título', () => {
    expect(
      discoverySearchQuerySchema.safeParse({
        q: '1'.repeat(ISBN_MAX_INPUT_LENGTH + 1),
        by: 'isbn',
      }).success,
    ).toBe(false);
    expect(
      discoverySearchQuerySchema.safeParse({
        q: 'a'.repeat(DISCOVERY_MAX_QUERY_LENGTH),
        by: 'title',
      }).success,
    ).toBe(true);
  });
});

describe('discoveryResultSchema', () => {
  it('acepta un resultado con una o dos fuentes', () => {
    expect(discoveryResultSchema.parse(result)).toEqual(result);
    expect(
      discoveryResultSchema.parse({ ...result, providers: ['open_library', 'google_books'] }),
    ).toMatchObject({ providers: ['open_library', 'google_books'] });
  });

  it('acepta un resultado mínimo sin ISBN ni metadatos', () => {
    expect(
      discoveryResultSchema.safeParse({
        providers: ['google_books'],
        title: 'Sin datos',
        authors: [],
        alreadyInLibrary: true,
      }).success,
    ).toBe(true);
  });

  it('rechaza fuentes vacías, desconocidas o repetidas de más', () => {
    expect(discoveryResultSchema.safeParse({ ...result, providers: [] }).success).toBe(false);
    expect(
      discoveryResultSchema.safeParse({
        ...result,
        providers: ['open_library', 'google_books', 'otra'],
      }).success,
    ).toBe(false);
  });

  it('rechaza portadas no https, ISBN inválido y campos extra', () => {
    expect(
      discoveryResultSchema.safeParse({ ...result, coverUrl: 'http://example.com/c.jpg' }).success,
    ).toBe(false);
    expect(discoveryResultSchema.safeParse({ ...result, isbn13: '123' }).success).toBe(false);
    expect(discoveryResultSchema.safeParse({ ...result, extra: true }).success).toBe(false);
  });
});

describe('discoverySearchResponseSchema', () => {
  it('acepta una página con metadatos completos', () => {
    expect(discoverySearchResponseSchema.parse({ data: [result], meta })).toEqual({
      data: [result],
      meta,
    });
  });

  it('acepta una página vacía', () => {
    expect(
      discoverySearchResponseSchema.safeParse({
        data: [],
        meta: { ...meta, total: 0, totalPages: 0 },
      }).success,
    ).toBe(true);
  });

  it('rechaza totales negativos, flags ausentes y campos extra', () => {
    expect(
      discoverySearchResponseSchema.safeParse({
        data: [],
        meta: { ...meta, total: -1 },
      }).success,
    ).toBe(false);
    expect(
      discoverySearchResponseSchema.safeParse({
        data: [],
        meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }).success,
    ).toBe(false);
    expect(
      discoverySearchResponseSchema.safeParse({
        data: [],
        meta: { ...meta, extra: true },
      }).success,
    ).toBe(false);
  });
});
