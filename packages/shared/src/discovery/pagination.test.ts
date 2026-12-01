import { describe, expect, it } from 'vitest';

import type { DiscoveryResult } from '../schemas/discovery.js';
import { buildDiscoveryMeta, buildDiscoveryPage } from './pagination.js';

const result = (title: string): DiscoveryResult => ({
  providers: ['open_library'],
  title,
  authors: [],
  alreadyInLibrary: false,
});

const results = Array.from({ length: 25 }, (_, index) => result(`Libro ${index + 1}`));

describe('buildDiscoveryMeta', () => {
  it('calcula el total y las páginas', () => {
    expect(
      buildDiscoveryMeta(25, 1, 10, { truncated: false, degraded: false }),
    ).toEqual({
      page: 1,
      limit: 10,
      total: 25,
      totalPages: 3,
      truncated: false,
      degraded: false,
    });
  });

  it('corrige una página fuera de rango a la última', () => {
    expect(buildDiscoveryMeta(25, 99, 10, { truncated: false, degraded: false }).page).toBe(3);
    expect(buildDiscoveryMeta(25, 0, 10, { truncated: false, degraded: false }).page).toBe(1);
  });

  it('mantiene la página 1 cuando no hay resultados', () => {
    expect(buildDiscoveryMeta(0, 5, 10, { truncated: true, degraded: true })).toEqual({
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0,
      truncated: true,
      degraded: true,
    });
  });
});

describe('buildDiscoveryPage', () => {
  it('devuelve la primera página y sus metadatos', () => {
    const page = buildDiscoveryPage(results, 1, 10, { truncated: false, degraded: false });

    expect(page.data).toHaveLength(10);
    expect(page.data[0]?.title).toBe('Libro 1');
    expect(page.meta).toMatchObject({ page: 1, total: 25, totalPages: 3 });
  });

  it('devuelve la última página parcial', () => {
    const page = buildDiscoveryPage(results, 3, 10, { truncated: true, degraded: false });

    expect(page.data).toHaveLength(5);
    expect(page.data[0]?.title).toBe('Libro 21');
    expect(page.meta).toMatchObject({ page: 3, total: 25, totalPages: 3, truncated: true });
  });

  it('corrige una página posterior a la última y no muta la lista', () => {
    const page = buildDiscoveryPage(results, 99, 10, { truncated: false, degraded: true });

    expect(page.data).toHaveLength(5);
    expect(page.meta.page).toBe(3);
    expect(page.meta.degraded).toBe(true);
    expect(results).toHaveLength(25);
  });

  it('devuelve una página vacía y página 1 si no hay resultados', () => {
    const page = buildDiscoveryPage([], 3, 10, { truncated: false, degraded: false });

    expect(page.data).toEqual([]);
    expect(page.meta).toMatchObject({ page: 1, total: 0, totalPages: 0 });
  });
});
