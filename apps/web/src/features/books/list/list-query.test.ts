import { BOOK_PAGE_DEFAULT } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import {
  hasActiveFilters,
  normalizePageAfterResponse,
  pageAfterDelete,
  parseListSearchParams,
  toListSearchParams,
} from './list-query';

describe('parseListSearchParams', () => {
  it('parte de los valores por defecto con la URL vacía', () => {
    expect(parseListSearchParams(new URLSearchParams())).toEqual({
      page: 1,
      limit: BOOK_PAGE_DEFAULT,
      sort: 'created_desc',
    });
  });

  it('lee búsqueda, estado, orden y página', () => {
    expect(
      parseListSearchParams(new URLSearchParams('q=dune&status=verified&sort=title_asc&page=3')),
    ).toEqual({
      page: 3,
      limit: BOOK_PAGE_DEFAULT,
      sort: 'title_asc',
      q: 'dune',
      status: 'verified',
    });
  });

  it('recorta la búsqueda y descarta valores vacíos', () => {
    expect(parseListSearchParams(new URLSearchParams('q=  dune  '))).toMatchObject({ q: 'dune' });
    expect(parseListSearchParams(new URLSearchParams('q=   '))).not.toHaveProperty('q');
  });

  it('descarta página, estado, orden y límite inválidos campo a campo', () => {
    expect(
      parseListSearchParams(
        new URLSearchParams('page=abc&status=otro&sort=inventado&limit=5&q=dune'),
      ),
    ).toEqual({
      page: 1,
      limit: BOOK_PAGE_DEFAULT,
      sort: 'created_desc',
      q: 'dune',
    });
    expect(parseListSearchParams(new URLSearchParams('page=0'))).toMatchObject({ page: 1 });
    expect(parseListSearchParams(new URLSearchParams('page=2.5'))).toMatchObject({ page: 1 });
  });

  it('descarta una búsqueda que supera el máximo', () => {
    const long = 'a'.repeat(101);
    expect(parseListSearchParams(new URLSearchParams({ q: long }))).not.toHaveProperty('q');
  });
});

describe('toListSearchParams', () => {
  it('omite los valores por defecto', () => {
    expect(
      toListSearchParams({ page: 1, limit: BOOK_PAGE_DEFAULT, sort: 'created_desc' }).toString(),
    ).toBe('');
  });

  it('serializa solo lo distinto', () => {
    const params = toListSearchParams({
      page: 3,
      limit: BOOK_PAGE_DEFAULT,
      sort: 'title_asc',
      q: 'dune',
      status: 'mismatch',
    });

    expect(params.toString()).toBe('page=3&q=dune&status=mismatch&sort=title_asc');
  });

  it('ida y vuelta conserva la consulta', () => {
    const query = {
      page: 2,
      limit: BOOK_PAGE_DEFAULT,
      sort: 'year_desc' as const,
      q: 'ursula le guin',
      status: 'no_isbn' as const,
    };

    expect(parseListSearchParams(toListSearchParams(query))).toEqual(query);
  });
});

describe('normalizePageAfterResponse', () => {
  const meta = { page: 5, limit: 20, total: 45, totalPages: 3 };

  it('deja la página pedida si existe', () => {
    expect(normalizePageAfterResponse({ ...meta, page: 2 }, 2)).toBe(2);
  });

  it('recorta a la última página disponible', () => {
    expect(normalizePageAfterResponse(meta, 5)).toBe(3);
  });

  it('vuelve a la primera página si el catálogo está vacío', () => {
    expect(normalizePageAfterResponse({ page: 1, limit: 20, total: 0, totalPages: 0 }, 4)).toBe(1);
  });
});

describe('pageAfterDelete', () => {
  it('mantiene la página si quedan libros en ella', () => {
    expect(pageAfterDelete({ page: 1, limit: 20, total: 45, totalPages: 3 }, 1, true)).toBe(1);
  });

  it('retrocede al borrar el único libro de una página', () => {
    expect(pageAfterDelete({ page: 2, limit: 20, total: 21, totalPages: 2 }, 2, true)).toBe(1);
  });

  it('vuelve a la primera página si no queda ninguno', () => {
    expect(pageAfterDelete({ page: 3, limit: 20, total: 1, totalPages: 1 }, 3, true)).toBe(1);
  });

  it('no cambia la página si el borrado fue ajeno a ella', () => {
    expect(pageAfterDelete({ page: 2, limit: 20, total: 45, totalPages: 3 }, 2, false)).toBe(2);
  });
});

describe('hasActiveFilters', () => {
  it('solo considera búsqueda y estado', () => {
    expect(hasActiveFilters({ page: 1, limit: 20, sort: 'created_desc' })).toBe(false);
    expect(hasActiveFilters({ page: 1, limit: 20, sort: 'title_asc' })).toBe(false);
    expect(hasActiveFilters({ page: 1, limit: 20, sort: 'created_desc', q: 'dune' })).toBe(true);
    expect(hasActiveFilters({ page: 1, limit: 20, sort: 'created_desc', status: 'verified' })).toBe(
      true,
    );
  });
});
