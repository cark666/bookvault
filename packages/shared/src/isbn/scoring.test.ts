import { describe, expect, it } from 'vitest';

import { rankCandidates, scoreCandidate } from './scoring.js';

const submitted = {
  isbn13: '9780306406157',
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  publishedYear: 1980,
};

describe('scoreCandidate', () => {
  it('da la puntuación máxima al ISBN, título, autoría y año exactos', () => {
    expect(
      scoreCandidate(submitted, {
        provider: 'open_library',
        isbn13: '9780306406157',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
      }),
    ).toBe(1);
  });

  it('penaliza un ISBN distinto aunque el título coincida', () => {
    expect(
      scoreCandidate(submitted, {
        provider: 'google_books',
        isbn13: '9780306406158',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
      }),
    ).toBeCloseTo(0.6);
  });
});

describe('rankCandidates', () => {
  it('ordena por puntuación y pone primero el ISBN exacto', () => {
    const result = rankCandidates(submitted, [
      {
        provider: 'google_books',
        isbn13: '9780306406158',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
      },
      {
        provider: 'open_library',
        isbn13: '9780306406157',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
      },
    ]);

    expect(result[0]?.isbn13).toBe('9780306406157');
    expect(result[0]?.score).toBe(1);
  });

  it('deduplica por isbn13 y conserva la mejor puntuación', () => {
    const result = rankCandidates(submitted, [
      {
        provider: 'google_books',
        isbn13: '9780306406157',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
      },
      {
        provider: 'google_books',
        isbn13: '9780306406157',
        title: 'Otro título',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
      },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]?.title).toBe('El nombre de la rosa');
  });

  it('recorta el resultado a cinco candidatos', () => {
    const candidates = Array.from({ length: 7 }, (_, index) => ({
      provider: 'google_books' as const,
      isbn13: `97803064061${String(index).padStart(2, '0')}`,
      title: `El nombre de la rosa ${index}`,
      authors: ['Umberto Eco'],
    }));

    expect(rankCandidates(submitted, candidates)).toHaveLength(5);
  });
});
