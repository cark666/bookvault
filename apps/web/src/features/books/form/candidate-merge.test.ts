import type { IsbnCandidate } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import { applyCandidate } from './candidate-merge';
import type { BookFormValues } from './form-values';

const candidate: IsbnCandidate = {
  provider: 'open_library',
  isbn13: '9780306406158',
  title: 'Edición del registro',
  authors: ['Frank Herbert'],
  publishedYear: 2001,
  publisher: 'Editorial del registro',
  coverUrl: 'https://covers.example/registro.jpg',
  score: 0.9,
};

const values: BookFormValues = {
  title: 'Mi título',
  authors: [],
  synopsis: 'Mi sinopsis',
  isbn: '9780306406157',
  publisher: '',
  coverUrl: '',
};

describe('applyCandidate', () => {
  it('completa solo los campos vacíos', () => {
    const next = applyCandidate(values, candidate);

    expect(next.title).toBe('Mi título');
    expect(next.authors).toEqual(['Frank Herbert']);
    expect(next.synopsis).toBe('Mi sinopsis');
    expect(next.publishedYear).toBe(2001);
    expect(next.publisher).toBe('Editorial del registro');
    expect(next.coverUrl).toBe('https://covers.example/registro.jpg');
  });

  it('no toca el ISBN escrito ni sobrescribe datos existentes', () => {
    const filled: BookFormValues = {
      ...values,
      authors: ['Autora propia'],
      publisher: 'Mi editorial',
      coverUrl: 'https://covers.example/mia.jpg',
    };

    const next = applyCandidate(filled, candidate);

    expect(next.isbn).toBe('9780306406157');
    expect(next.authors).toEqual(['Autora propia']);
    expect(next.publisher).toBe('Mi editorial');
    expect(next.coverUrl).toBe('https://covers.example/mia.jpg');
  });
});
