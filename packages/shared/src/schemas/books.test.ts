import { describe, expect, it } from 'vitest';

import {
  bookCreateRequestSchema,
  bookIdParamSchema,
  bookListQuerySchema,
  bookSchema,
  bookUpdateRequestSchema,
} from './books.js';

const book = {
  id: '65f2b1c3d4e5f60718293a4b',
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  synopsis: 'Un monasterio y un crimen.',
  isbn13: '9780306406157',
  publishedYear: 1980,
  publisher: 'Bompiani',
  coverUrl: 'https://example.com/cover.jpg',
  validation: {
    status: 'verified',
    checkedAt: '2026-11-30T12:00:00.000Z',
    registryTitle: 'El nombre de la rosa',
    registryAuthors: ['Umberto Eco'],
    registrySynopsis: 'Un monasterio y un crimen.',
    differences: [],
  },
  createdAt: '2026-11-30T12:00:00.000Z',
  updatedAt: '2026-11-30T12:00:00.000Z',
};

describe('bookSchema', () => {
  it('acepta un libro completo con sinopsis del registro', () => {
    expect(bookSchema.parse(book)).toEqual(book);
  });

  it('acepta un libro sin ISBN y con motivo', () => {
    const result = bookSchema.safeParse({
      id: book.id,
      title: 'Libro antiguo',
      authors: [],
      validation: { status: 'no_isbn', checkedAt: book.createdAt },
      isSelfPublished: true,
      noIsbnReason: 'old',
      createdAt: book.createdAt,
      updatedAt: book.updatedAt,
    });

    expect(result.success).toBe(true);
  });

  it('rechaza ids, estados y validaciones incompletas', () => {
    expect(bookSchema.safeParse({ ...book, id: '123' }).success).toBe(false);
    expect(bookSchema.safeParse({ ...book, extra: true }).success).toBe(false);
    expect(
      bookSchema.safeParse({
        ...book,
        validation: { status: 'verified', checkedAt: book.createdAt },
      }).success,
    ).toBe(false);
    expect(
      bookSchema.safeParse({
        ...book,
        validation: { status: 'invalid_isbn', checkedAt: book.createdAt },
      }).success,
    ).toBe(false);
  });

  it('rechaza una portada que no sea https', () => {
    expect(
      bookSchema.safeParse({ ...book, coverUrl: 'http://example.com/cover.jpg' }).success,
    ).toBe(false);
  });
});

describe('bookCreateRequestSchema', () => {
  it('acepta un alta con ISBN y aplica autores vacíos por defecto', () => {
    expect(bookCreateRequestSchema.parse({ title: 'Libro', isbn: '9780306406157' })).toEqual({
      title: 'Libro',
      authors: [],
      isbn: '9780306406157',
    });
  });

  it('acepta un alta sin ISBN con motivo y sinopsis', () => {
    const result = bookCreateRequestSchema.parse({
      title: 'Libro antiguo',
      authors: ['Autora'],
      synopsis: 'Una historia breve.',
      noIsbnReason: 'old',
    });

    expect(result.noIsbnReason).toBe('old');
    expect(result.synopsis).toBe('Una historia breve.');
  });

  it('trata la sinopsis vacía como ausente', () => {
    const result = bookCreateRequestSchema.parse({
      title: 'Libro',
      isbn: '9780306406157',
      synopsis: '   ',
    });

    expect(result.synopsis).toBeUndefined();
  });

  it('rechaza ISBN sin motivo, motivo con ISBN y campos desconocidos', () => {
    expect(bookCreateRequestSchema.safeParse({ title: 'Libro' }).success).toBe(false);
    expect(
      bookCreateRequestSchema.safeParse({
        title: 'Libro',
        isbn: '9780306406157',
        noIsbnReason: 'old',
      }).success,
    ).toBe(false);
    expect(
      bookCreateRequestSchema.safeParse({
        title: 'Libro',
        isbn: '9780306406157',
        extra: true,
      }).success,
    ).toBe(false);
  });

  it('rechaza portadas http y años fuera de rango', () => {
    expect(
      bookCreateRequestSchema.safeParse({
        title: 'Libro',
        isbn: '9780306406157',
        coverUrl: 'http://example.com/cover.jpg',
      }).success,
    ).toBe(false);
    expect(
      bookCreateRequestSchema.safeParse({
        title: 'Libro',
        isbn: '9780306406157',
        publishedYear: 3001,
      }).success,
    ).toBe(false);
  });
});

describe('bookUpdateRequestSchema', () => {
  it('acepta una edición parcial y el null para vaciar', () => {
    expect(
      bookUpdateRequestSchema.parse({
        title: 'Otro título',
        synopsis: null,
        publishedYear: null,
      }),
    ).toEqual({ title: 'Otro título', synopsis: null, publishedYear: null });
  });

  it('exige motivo al quitar el ISBN', () => {
    expect(bookUpdateRequestSchema.safeParse({ isbn: null }).success).toBe(false);
    expect(
      bookUpdateRequestSchema.parse({ isbn: null, noIsbnReason: 'old' }),
    ).toEqual({ isbn: null, noIsbnReason: 'old' });
  });

  it('trata el ISBN vacío como quitar el ISBN', () => {
    expect(
      bookUpdateRequestSchema.parse({ isbn: '   ', noIsbnReason: 'unknown' }),
    ).toEqual({ isbn: null, noIsbnReason: 'unknown' });
  });

  it('rechaza motivo junto a un ISBN y un cuerpo vacío', () => {
    expect(
      bookUpdateRequestSchema.safeParse({ isbn: '9780306406157', noIsbnReason: 'old' }).success,
    ).toBe(false);
    expect(bookUpdateRequestSchema.safeParse({ noIsbnReason: 'old' }).success).toBe(false);
    expect(bookUpdateRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('bookListQuerySchema', () => {
  it('aplica página, límite y orden por defecto', () => {
    expect(bookListQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
      sort: 'created_desc',
    });
  });

  it('convierte los valores de la query', () => {
    expect(
      bookListQuerySchema.parse({
        page: '2',
        limit: '50',
        q: '  Eco  ',
        status: 'mismatch',
        sort: 'title_asc',
      }),
    ).toEqual({
      page: 2,
      limit: 50,
      q: 'Eco',
      status: 'mismatch',
      sort: 'title_asc',
    });
  });

  it('rechaza página, límite y orden fuera de rango', () => {
    expect(bookListQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(bookListQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(bookListQuerySchema.safeParse({ page: 'dos' }).success).toBe(false);
    expect(bookListQuerySchema.safeParse({ sort: 'author' }).success).toBe(false);
    expect(bookListQuerySchema.safeParse({ status: 'invalid_isbn' }).success).toBe(false);
    expect(bookListQuerySchema.safeParse({ extra: '1' }).success).toBe(false);
  });

  it('limita la longitud de la búsqueda', () => {
    expect(bookListQuerySchema.safeParse({ q: 'x'.repeat(101) }).success).toBe(false);
  });
});

describe('bookIdParamSchema', () => {
  it('acepta un ObjectId hexadecimal y rechaza el resto', () => {
    expect(bookIdParamSchema.safeParse({ id: book.id }).success).toBe(true);
    expect(bookIdParamSchema.safeParse({ id: 'no-es-un-id' }).success).toBe(false);
    expect(bookIdParamSchema.safeParse({ id: '65F2B1C3D4E5F60718293A4B' }).success).toBe(true);
  });
});
