import { describe, expect, it } from 'vitest';

import { buildPaginationMeta } from './pagination.js';

describe('buildPaginationMeta', () => {
  it('devuelve cero páginas para un catálogo vacío', () => {
    expect(buildPaginationMeta(0, 1, 20)).toEqual({
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
  });

  it('redondea hacia arriba el total de páginas', () => {
    expect(buildPaginationMeta(41, 3, 20)).toEqual({
      page: 3,
      limit: 20,
      total: 41,
      totalPages: 3,
    });
  });

  it('no añade una página extra cuando el total es múltiplo del límite', () => {
    expect(buildPaginationMeta(40, 2, 20).totalPages).toBe(2);
  });
});
