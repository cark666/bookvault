import type { DiscoveryResult } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import { resultKey, toAddPayload } from './add-payload';

const result: DiscoveryResult = {
  providers: ['open_library', 'google_books'],
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  isbn13: '9788426418197',
  publishedYear: 2010,
  publisher: 'LUMEN',
  coverUrl: 'https://example.com/cover.jpg',
  alreadyInLibrary: false,
};

describe('toAddPayload', () => {
  it('convierte un resultado con ISBN en un alta con ISBN', () => {
    expect(toAddPayload(result)).toEqual({
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      isbn: '9788426418197',
      publishedYear: 2010,
      publisher: 'LUMEN',
      coverUrl: 'https://example.com/cover.jpg',
    });
  });

  it('ignora el motivo si el resultado tiene ISBN', () => {
    expect(toAddPayload(result, 'old')).not.toHaveProperty('noIsbnReason');
  });

  it('exige motivo para un resultado sin ISBN', () => {
    const withoutIsbn = { ...result, isbn13: undefined };

    expect(() => toAddPayload(withoutIsbn)).toThrow(/motivo/i);
    expect(toAddPayload(withoutIsbn, 'old')).toEqual({
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      publishedYear: 2010,
      publisher: 'LUMEN',
      coverUrl: 'https://example.com/cover.jpg',
      noIsbnReason: 'old',
    });
  });

  it('omite los campos opcionales ausentes', () => {
    const minimal: DiscoveryResult = {
      providers: ['google_books'],
      title: 'Libro',
      authors: [],
      alreadyInLibrary: false,
    };

    expect(toAddPayload(minimal, 'unknown')).toEqual({
      title: 'Libro',
      authors: [],
      noIsbnReason: 'unknown',
    });
  });
});

describe('resultKey', () => {
  it('usa el ISBN cuando existe', () => {
    expect(resultKey(result)).toBe('9788426418197');
  });

  it('normaliza título y autoría cuando no hay ISBN', () => {
    const left: DiscoveryResult = {
      providers: ['open_library'],
      title: 'El nombre de la rosa',
      authors: ['Eco, Umberto'],
      alreadyInLibrary: false,
    };
    const right: DiscoveryResult = {
      providers: ['google_books'],
      title: 'EL NOMBRE DE LA ROSA',
      authors: ['umberto eco'],
      alreadyInLibrary: false,
    };

    expect(resultKey(left)).toBe(resultKey(right));
    expect(resultKey({ ...left, title: 'Otro libro' })).not.toBe(resultKey(left));
  });
});
