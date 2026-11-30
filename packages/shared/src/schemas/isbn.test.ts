import { describe, expect, it } from 'vitest';

import {
  isbnCandidateSchema,
  isbnValidateRequestSchema,
  isbnValidateResponseSchema,
  isbnValidationStatusSchema,
} from './isbn.js';

describe('isbnValidateRequestSchema', () => {
  it('acepta un ISBN con título, autoría, año y editorial', () => {
    const request = {
      isbn: '0-306-40615-2',
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      publishedYear: 1980,
      publisher: 'Bompiani',
    };

    expect(isbnValidateRequestSchema.parse(request)).toEqual(request);
  });

  it('acepta un libro sin ISBN con motivo válido', () => {
    const request = {
      title: 'Libro antiguo',
      authors: ['Autor Desconocido'],
      noIsbnReason: 'old',
    };

    expect(isbnValidateRequestSchema.parse(request)).toEqual(request);
  });

  it('rechaza un libro sin ISBN sin motivo', () => {
    expect(
      isbnValidateRequestSchema.safeParse({
        title: 'Libro antiguo',
        authors: ['Autor Desconocido'],
      }).success,
    ).toBe(false);
  });

  it('rechaza ISBN y motivo a la vez', () => {
    expect(
      isbnValidateRequestSchema.safeParse({
        isbn: '0-306-40615-2',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        noIsbnReason: 'old',
      }).success,
    ).toBe(false);
  });

  it('trata un ISBN en blanco como ausente', () => {
    const result = isbnValidateRequestSchema.safeParse({
      isbn: '   ',
      title: 'Libro antiguo',
      authors: [],
      noIsbnReason: 'unknown',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isbn).toBeUndefined();
    }
  });

  it('aplica una lista de autores vacía por defecto', () => {
    expect(
      isbnValidateRequestSchema.parse({ title: 'Sin autoría', noIsbnReason: 'unknown' }),
    ).toEqual({
      title: 'Sin autoría',
      authors: [],
      noIsbnReason: 'unknown',
    });
  });

  it('rechaza campos desconocidos, títulos largos y demasiados autores', () => {
    expect(
      isbnValidateRequestSchema.safeParse({
        title: 'Título',
        authors: [],
        extra: true,
      }).success,
    ).toBe(false);

    expect(
      isbnValidateRequestSchema.safeParse({
        title: 'x'.repeat(301),
        authors: [],
      }).success,
    ).toBe(false);

    expect(
      isbnValidateRequestSchema.safeParse({
        title: 'Título',
        authors: Array.from({ length: 21 }, (_, index) => `Autor ${index}`),
      }).success,
    ).toBe(false);
  });
});

describe('isbnCandidateSchema', () => {
  it('acepta una portada https', () => {
    expect(
      isbnCandidateSchema.safeParse({
        provider: 'google_books',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        coverUrl: 'https://example.com/cover.jpg',
        score: 0.9,
      }).success,
    ).toBe(true);
  });

  it('rechaza una portada http', () => {
    expect(
      isbnCandidateSchema.safeParse({
        provider: 'google_books',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        coverUrl: 'http://example.com/cover.jpg',
        score: 0.9,
      }).success,
    ).toBe(false);
  });
});

describe('isbnValidateResponseSchema', () => {
  const base = {
    isbn13: '9780306406157',
    checkedAt: '2026-11-30T00:00:00Z',
  };

  it('acepta una respuesta verified', () => {
    expect(
      isbnValidateResponseSchema.safeParse({
        status: 'verified',
        ...base,
        registryTitle: 'El nombre de la rosa',
        registryAuthors: ['Umberto Eco'],
        differences: [],
        candidates: [],
      }).success,
    ).toBe(true);
  });

  it('acepta una respuesta not_found', () => {
    expect(
      isbnValidateResponseSchema.safeParse({
        status: 'not_found',
        ...base,
        candidates: [],
      }).success,
    ).toBe(true);
  });

  it('acepta registrySynopsis opcional y limita su longitud', () => {
    const verified = {
      status: 'verified',
      ...base,
      registryTitle: 'El nombre de la rosa',
      registryAuthors: ['Umberto Eco'],
      differences: [],
      candidates: [],
    };

    expect(
      isbnValidateResponseSchema.safeParse({
        ...verified,
        registrySynopsis: 'Un monasterio y un crimen.',
      }).success,
    ).toBe(true);

    expect(
      isbnValidateResponseSchema.safeParse({
        ...verified,
        registrySynopsis: 'x'.repeat(4001),
      }).success,
    ).toBe(false);
  });

  it('acepta una respuesta no_isbn', () => {
    expect(
      isbnValidateResponseSchema.safeParse({
        status: 'no_isbn',
        isSelfPublished: true,
        noIsbnReason: 'self_published',
      }).success,
    ).toBe(true);
  });

  it('rechaza estados desconocidos y fechas inválidas', () => {
    expect(
      isbnValidateResponseSchema.safeParse({
        status: 'invalid_isbn',
        ...base,
        candidates: [],
      }).success,
    ).toBe(false);

    expect(
      isbnValidateResponseSchema.safeParse({
        status: 'not_found',
        isbn13: '9780306406157',
        checkedAt: 'ayer',
        candidates: [],
      }).success,
    ).toBe(false);
  });
});

describe('isbnValidationStatusSchema', () => {
  it('enumera los cinco estados de la spec', () => {
    expect(isbnValidationStatusSchema.options).toEqual([
      'verified',
      'mismatch',
      'not_found',
      'no_isbn',
      'invalid_isbn',
    ]);
  });
});
