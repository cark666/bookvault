import { describe, expect, it } from 'vitest';

import type { DiscoveryResult } from '../schemas/discovery.js';
import {
  markAlreadyInLibrary,
  mergeDiscoveryResults,
  sortExactIsbnFirst,
  titleAuthorsKey,
  type DiscoverySourceRecord,
} from './merge.js';

const record = (overrides: Partial<DiscoverySourceRecord> = {}): DiscoverySourceRecord => ({
  provider: 'open_library',
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  isbn13: '9780306406157',
  publishedYear: 1980,
  publisher: 'Bompiani',
  coverUrl: 'https://example.com/cover.jpg',
  ...overrides,
});

describe('mergeDiscoveryResults', () => {
  it('intercala los resultados por turnos y respeta el orden de cada fuente', () => {
    const openLibrary = [
      record({ title: 'Uno', authors: [], isbn13: '9780000000001' }),
      record({ title: 'Dos', authors: [], isbn13: '9780000000002' }),
    ];
    const googleBooks = [
      record({
        provider: 'google_books',
        title: 'Tres',
        authors: [],
        isbn13: '9780000000003',
      }),
    ];

    expect(mergeDiscoveryResults(openLibrary, googleBooks).map((item) => item.title)).toEqual([
      'Uno',
      'Tres',
      'Dos',
    ]);
  });

  it('fusiona el mismo ISBN en un resultado con las dos fuentes', () => {
    const openLibrary = record({ publisher: undefined });
    const googleBooks = record({
      provider: 'google_books',
      publisher: 'Bompiani',
      coverUrl: 'https://example.com/google.jpg',
    });

    const merged = mergeDiscoveryResults([openLibrary], [googleBooks]);

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      providers: ['open_library', 'google_books'],
      title: 'El nombre de la rosa',
      isbn13: '9780306406157',
      publisher: 'Bompiani',
      coverUrl: 'https://example.com/cover.jpg',
      alreadyInLibrary: false,
    });
  });

  it('fusiona por título y autoría normalizados cuando no hay ISBN', () => {
    const openLibrary = record({
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      isbn13: undefined,
    });
    const googleBooks = record({
      provider: 'google_books',
      title: 'EL NOMBRE DE LA ROSA',
      authors: ['umberto eco'],
      isbn13: undefined,
    });

    const merged = mergeDiscoveryResults([openLibrary], [googleBooks]);

    expect(merged).toHaveLength(1);
    expect(merged[0]?.providers).toEqual(['open_library', 'google_books']);
  });

  it('no fusiona títulos iguales con ISBN distintos', () => {
    const openLibrary = record({ title: 'El nombre de la rosa', isbn13: '9780306406157' });
    const googleBooks = record({
      provider: 'google_books',
      title: 'El nombre de la rosa',
      isbn13: '9780306406158',
    });

    expect(mergeDiscoveryResults([openLibrary], [googleBooks])).toHaveLength(2);
  });

  it('fusiona un resultado sin ISBN con otro que sí lo tiene', () => {
    const openLibrary = record({ isbn13: undefined, title: 'Libro', authors: ['Autora'] });
    const googleBooks = record({
      provider: 'google_books',
      isbn13: '9780306406157',
      title: 'Libro',
      authors: ['Autora'],
    });

    const merged = mergeDiscoveryResults([openLibrary], [googleBooks]);

    expect(merged).toHaveLength(1);
    expect(merged[0]?.isbn13).toBe('9780306406157');
    expect(merged[0]?.providers).toEqual(['open_library', 'google_books']);
  });

  it('fusiona también cuando el ISBN llega primero y el resultado sin ISBN después', () => {
    const openLibrary = record({ isbn13: '9780306406157', title: 'Libro', authors: ['Autora'] });
    const googleBooks = record({
      provider: 'google_books',
      isbn13: undefined,
      title: 'Libro',
      authors: ['Autora'],
    });

    const merged = mergeDiscoveryResults([openLibrary], [googleBooks]);

    expect(merged).toHaveLength(1);
    expect(merged[0]?.isbn13).toBe('9780306406157');
    expect(merged[0]?.providers).toEqual(['open_library', 'google_books']);
  });

  it('completa los campos ausentes sin sobrescribir los existentes', () => {
    const openLibrary = record({
      authors: [],
      publisher: undefined,
      coverUrl: undefined,
    });
    const googleBooks = record({
      provider: 'google_books',
      authors: ['Umberto Eco'],
      publishedYear: 1983,
      publisher: 'Bompiani',
      coverUrl: 'https://example.com/google.jpg',
    });

    const [merged] = mergeDiscoveryResults([openLibrary], [googleBooks]);

    expect(merged).toMatchObject({
      authors: ['Umberto Eco'],
      publishedYear: 1980,
      publisher: 'Bompiani',
      coverUrl: 'https://example.com/google.jpg',
    });
  });

  it('devuelve una lista vacía si no hay resultados', () => {
    expect(mergeDiscoveryResults([], [])).toEqual([]);
  });
});

describe('titleAuthorsKey', () => {
  it('ignora mayúsculas, acentos y el orden de las autorías', () => {
    const left = titleAuthorsKey({ title: 'El nombre de la rosa', authors: ['Eco, Umberto'] });
    const right = titleAuthorsKey({ title: 'el NOMBRE de la rosa', authors: ['umberto eco'] });

    expect(left).toBe(right);
  });
});

describe('markAlreadyInLibrary', () => {
  it('marca solo los ISBN existentes y no muta la lista original', () => {
    const results: DiscoveryResult[] = [
      {
        providers: ['open_library'],
        title: 'Uno',
        authors: [],
        isbn13: '9780000000001',
        alreadyInLibrary: false,
      },
      {
        providers: ['google_books'],
        title: 'Dos',
        authors: [],
        isbn13: '9780000000002',
        alreadyInLibrary: false,
      },
      {
        providers: ['open_library'],
        title: 'Sin ISBN',
        authors: [],
        alreadyInLibrary: false,
      },
    ];

    const marked = markAlreadyInLibrary(results, new Set(['9780000000002']));

    expect(marked.map((item) => item.alreadyInLibrary)).toEqual([false, true, false]);
    expect(results.map((item) => item.alreadyInLibrary)).toEqual([false, false, false]);
    expect(marked).not.toBe(results);
  });
});

describe('sortExactIsbnFirst', () => {
  const result = (title: string, isbn13?: string): DiscoveryResult => ({
    providers: ['open_library'],
    title,
    authors: [],
    ...(isbn13 ? { isbn13 } : {}),
    alreadyInLibrary: false,
  });

  it('coloca el ISBN exacto primero y mantiene el orden del resto', () => {
    const sorted = sortExactIsbnFirst(
      [result('Uno', '9780000000001'), result('Dos', '9780000000002'), result('Tres')],
      '9780000000002',
    );

    expect(sorted.map((item) => item.title)).toEqual(['Dos', 'Uno', 'Tres']);
  });

  it('no muta la lista original', () => {
    const results = [result('Uno', '9780000000001'), result('Dos', '9780000000002')];
    const sorted = sortExactIsbnFirst(results, '9780000000002');

    expect(sorted).not.toBe(results);
    expect(results.map((item) => item.title)).toEqual(['Uno', 'Dos']);
  });
});
