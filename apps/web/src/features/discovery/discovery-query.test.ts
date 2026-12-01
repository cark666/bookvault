import { DISCOVERY_PAGE_DEFAULT, ISBN_MAX_INPUT_LENGTH } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import {
  parseDiscoverySearchParams,
  toDiscoveryQuery,
  toDiscoverySearchParams,
} from './discovery-query';

describe('parseDiscoverySearchParams', () => {
  it('parte de los valores por defecto con la URL vacía', () => {
    expect(parseDiscoverySearchParams(new URLSearchParams())).toEqual({
      q: '',
      by: 'title',
      page: 1,
    });
  });

  it('lee y recorta el texto, el modo y la página', () => {
    expect(
      parseDiscoverySearchParams(new URLSearchParams('q=  umberto eco  &by=author&page=3')),
    ).toEqual({
      q: 'umberto eco',
      by: 'author',
      page: 3,
    });
  });

  it('descarta modo y página inválidos campo a campo', () => {
    expect(
      parseDiscoverySearchParams(new URLSearchParams('q=eco&by=publisher&page=0')),
    ).toEqual({
      q: 'eco',
      by: 'title',
      page: 1,
    });
    expect(parseDiscoverySearchParams(new URLSearchParams('page=2.5'))).toMatchObject({
      page: 1,
    });
  });

  it('limita el texto al máximo del modo, también en ISBN', () => {
    expect(
      parseDiscoverySearchParams(new URLSearchParams({ q: 'x'.repeat(101) })).q,
    ).toHaveLength(100);
    expect(
      parseDiscoverySearchParams(new URLSearchParams({ q: '1'.repeat(33), by: 'isbn' })).q,
    ).toHaveLength(ISBN_MAX_INPUT_LENGTH);
  });
});

describe('toDiscoverySearchParams', () => {
  it('omite los valores por defecto', () => {
    expect(
      toDiscoverySearchParams({ q: '', by: 'title', page: 1 }).toString(),
    ).toBe('');
  });

  it('serializa solo lo distinto', () => {
    expect(
      toDiscoverySearchParams({ q: 'umberto eco', by: 'author', page: 2 }).toString(),
    ).toBe('q=umberto+eco&by=author&page=2');
  });

  it('ida y vuelta conserva la búsqueda', () => {
    const state = { q: '9788426418197', by: 'isbn' as const, page: 4 };

    expect(parseDiscoverySearchParams(toDiscoverySearchParams(state))).toEqual(state);
  });
});

describe('toDiscoveryQuery', () => {
  it('devuelve null si no hay texto', () => {
    expect(toDiscoveryQuery({ q: '   ', by: 'title', page: 1 })).toBeNull();
  });

  it('construye la consulta con el límite fijo y recorta el texto', () => {
    expect(toDiscoveryQuery({ q: '  eco  ', by: 'author', page: 2 })).toEqual({
      q: 'eco',
      by: 'author',
      page: 2,
      limit: DISCOVERY_PAGE_DEFAULT,
    });
    expect(toDiscoveryQuery({ q: 'x'.repeat(101), by: 'title', page: 1 })?.q).toHaveLength(100);
    expect(
      toDiscoveryQuery({ q: '1'.repeat(33), by: 'isbn', page: 1 })?.q,
    ).toHaveLength(ISBN_MAX_INPUT_LENGTH);
  });
});
