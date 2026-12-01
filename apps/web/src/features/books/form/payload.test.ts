import type { Book } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import { formValuesFromBook } from './form-values';
import { toUpdateRequest } from './payload';

const book: Book = {
  id: '507f1f77bcf86cd799439011',
  title: 'Dune',
  authors: ['Frank Herbert'],
  synopsis: 'Una sinopsis',
  isbn13: '9780441172719',
  publishedYear: 1965,
  publisher: 'Chilton',
  coverUrl: 'https://covers.example/dune.jpg',
  validation: {
    status: 'verified',
    checkedAt: '2026-12-01T10:00:00.000Z',
    registryTitle: 'Dune',
    registryAuthors: ['Frank Herbert'],
    differences: [],
  },
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

describe('toUpdateRequest', () => {
  it('devuelve null cuando no hay cambios', () => {
    expect(toUpdateRequest(book, formValuesFromBook(book))).toBeNull();
  });

  it('envía solo el título modificado y recortado', () => {
    const values = { ...formValuesFromBook(book), title: '  Dune Messiah  ' };

    expect(toUpdateRequest(book, values)).toEqual({ title: 'Dune Messiah' });
  });

  it('normaliza la autoría y detecta altas y bajas', () => {
    const values = {
      ...formValuesFromBook(book),
      authors: [' Frank Herbert ', '', 'Brian Herbert'],
    };

    expect(toUpdateRequest(book, values)).toEqual({
      authors: ['Frank Herbert', 'Brian Herbert'],
    });
  });

  it('envía null al vaciar un opcional que tenía valor', () => {
    const values = {
      ...formValuesFromBook(book),
      synopsis: '',
      publisher: '   ',
      coverUrl: '',
    };

    expect(toUpdateRequest(book, values)).toEqual({
      synopsis: null,
      publisher: null,
      coverUrl: null,
    });
  });

  it('omite los opcionales que ya estaban vacíos', () => {
    const emptyBook: Book = {
      ...book,
      synopsis: undefined,
      publisher: undefined,
      coverUrl: undefined,
      publishedYear: undefined,
    };
    const values = { ...formValuesFromBook(emptyBook), synopsis: '  ' };

    expect(toUpdateRequest(emptyBook, values)).toBeNull();
  });

  it('detecta el cambio de año', () => {
    const values = { ...formValuesFromBook(book), publishedYear: 1966 };

    expect(toUpdateRequest(book, values)).toEqual({ publishedYear: 1966 });
  });

  it('envía el ISBN nuevo', () => {
    const values = { ...formValuesFromBook(book), isbn: '9780441013593' };

    expect(toUpdateRequest(book, values)).toEqual({ isbn: '9780441013593' });
  });

  it('quita el ISBN junto con el motivo', () => {
    const values = { ...formValuesFromBook(book), isbn: '', noIsbnReason: 'old' as const };

    expect(toUpdateRequest(book, values)).toEqual({ isbn: null, noIsbnReason: 'old' });
  });

  it('cambiar solo el motivo envía isbn: null junto al motivo nuevo', () => {
    const noIsbnBook: Book = {
      ...book,
      isbn13: undefined,
      validation: { status: 'no_isbn', checkedAt: '2026-12-01T10:00:00.000Z' },
      noIsbnReason: 'old',
      isSelfPublished: true,
    };
    const values = { ...formValuesFromBook(noIsbnBook), noIsbnReason: 'unknown' as const };

    expect(toUpdateRequest(noIsbnBook, values)).toEqual({
      isbn: null,
      noIsbnReason: 'unknown',
    });
  });

  it('al añadir un ISBN limpia el motivo anterior', () => {
    const noIsbnBook: Book = {
      ...book,
      isbn13: undefined,
      validation: { status: 'no_isbn', checkedAt: '2026-12-01T10:00:00.000Z' },
      noIsbnReason: 'unknown',
      isSelfPublished: true,
    };
    const values = { ...formValuesFromBook(noIsbnBook), isbn: '9780441172719' };

    expect(toUpdateRequest(noIsbnBook, values)).toEqual({
      isbn: '9780441172719',
      noIsbnReason: null,
    });
  });

  it('no envía claves con undefined', () => {
    const values = { ...formValuesFromBook(book), title: 'Dune' };
    const update = toUpdateRequest(book, values);

    expect(update).toBeNull();
  });
});
