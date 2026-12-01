import type { IsbnValidateResponse } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import type { BookFormValues } from './form-values';
import { applyRegistryDifferences } from './registry-merge';

type MatchResponse = Extract<IsbnValidateResponse, { status: 'verified' | 'mismatch' }>;

const values: BookFormValues = {
  title: 'Dune',
  authors: [],
  synopsis: '',
  isbn: '9780306406157',
  publishedYear: 1965,
  publisher: 'Chilton',
  coverUrl: 'https://covers.example/dune.jpg',
};

const verified: MatchResponse = {
  status: 'verified',
  isbn13: '9780306406157',
  registryTitle: 'Dune (registro)',
  registryAuthors: ['Frank Herbert'],
  registrySynopsis: 'Sinopsis del registro',
  differences: [],
  candidates: [],
  checkedAt: '2026-12-01T10:00:00.000Z',
};

const mismatch: MatchResponse = {
  status: 'mismatch',
  isbn13: '9780306406157',
  registryTitle: 'Dune Messiah',
  registryAuthors: ['Frank Herbert'],
  registrySynopsis: 'Sinopsis del registro',
  differences: [
    { field: 'title', submitted: 'Dune', registry: 'Dune Messiah' },
    { field: 'year', submitted: '1965', registry: '1966' },
    { field: 'publisher', submitted: 'Chilton', registry: 'Chilton Press' },
  ],
  candidates: [],
  checkedAt: '2026-12-01T10:00:00.000Z',
};

describe('applyRegistryDifferences', () => {
  it('en verified completa solo los campos vacíos y respeta lo escrito', () => {
    const next = applyRegistryDifferences(values, verified);

    expect(next.title).toBe('Dune');
    expect(next.authors).toEqual(['Frank Herbert']);
    expect(next.synopsis).toBe('Sinopsis del registro');
    expect(next.publishedYear).toBe(1965);
    expect(next.publisher).toBe('Chilton');
    expect(next.isbn).toBe('9780306406157');
    expect(next.coverUrl).toBe('https://covers.example/dune.jpg');
  });

  it('en mismatch sustituye por el registro y toma año y editorial de las diferencias', () => {
    const next = applyRegistryDifferences(values, mismatch);

    expect(next.title).toBe('Dune Messiah');
    expect(next.authors).toEqual(['Frank Herbert']);
    expect(next.synopsis).toBe('Sinopsis del registro');
    expect(next.publishedYear).toBe(1966);
    expect(next.publisher).toBe('Chilton Press');
    expect(next.isbn).toBe('9780306406157');
    expect(next.coverUrl).toBe('https://covers.example/dune.jpg');
  });

  it('en mismatch conserva la sinopsis si el registro no la trae', () => {
    const withoutSynopsis: MatchResponse = { ...mismatch, registrySynopsis: undefined };

    expect(applyRegistryDifferences({ ...values, synopsis: 'Mía' }, withoutSynopsis).synopsis).toBe(
      'Mía',
    );
  });
});
