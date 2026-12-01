import type { Book } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import {
  emptyFormValues,
  formValuesFromBook,
  hasUnsavedChanges,
  mapContractIssues,
} from './form-values';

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

describe('emptyFormValues', () => {
  it('parte con cadenas vacías y sin motivo', () => {
    expect(emptyFormValues()).toEqual({
      title: '',
      authors: [],
      synopsis: '',
      isbn: '',
      publisher: '',
      coverUrl: '',
    });
  });
});

describe('formValuesFromBook', () => {
  it('precarga todos los campos del libro', () => {
    expect(formValuesFromBook(book)).toEqual({
      title: 'Dune',
      authors: ['Frank Herbert'],
      synopsis: 'Una sinopsis',
      isbn: '9780441172719',
      publishedYear: 1965,
      publisher: 'Chilton',
      coverUrl: 'https://covers.example/dune.jpg',
    });
  });

  it('usa cadenas vacías y conserva el motivo cuando falta el ISBN', () => {
    const noIsbnBook: Book = {
      ...book,
      isbn13: undefined,
      synopsis: undefined,
      publishedYear: undefined,
      publisher: undefined,
      coverUrl: undefined,
      validation: { status: 'no_isbn', checkedAt: '2026-12-01T10:00:00.000Z' },
      noIsbnReason: 'old',
    };

    expect(formValuesFromBook(noIsbnBook)).toMatchObject({
      isbn: '',
      synopsis: '',
      publisher: '',
      coverUrl: '',
      noIsbnReason: 'old',
    });
    expect(formValuesFromBook(noIsbnBook)).not.toHaveProperty('publishedYear');
  });
});

describe('hasUnsavedChanges', () => {
  it('no considera cambios cuando el formulario está limpio y el interruptor no cambia', () => {
    expect(hasUnsavedChanges(false, false, false)).toBe(false);
    expect(hasUnsavedChanges(false, true, true)).toBe(false);
  });

  it('detecta los campos sucios del formulario', () => {
    expect(hasUnsavedChanges(true, false, false)).toBe(true);
  });

  it('incluye el interruptor de ISBN, que vive fuera de react-hook-form', () => {
    expect(hasUnsavedChanges(false, true, false)).toBe(true);
    expect(hasUnsavedChanges(false, false, true)).toBe(true);
  });
});

describe('mapContractIssues', () => {
  it('conserva las rutas de campos normales', () => {
    expect(
      mapContractIssues(
        [
          { path: 'title', message: 'es obligatorio' },
          { path: 'authors.0', message: 'es obligatorio' },
        ],
        false,
      ),
    ).toEqual([
      { path: 'title', message: 'es obligatorio' },
      { path: 'authors.0', message: 'es obligatorio' },
    ]);
  });

  it('lleva el error del motivo al grupo cuando el interruptor está activo', () => {
    expect(mapContractIssues([{ path: 'noIsbnReason', message: 'es obligatorio' }], true)).toEqual([
      { path: 'noIsbn', message: 'es obligatorio' },
    ]);
  });

  it('pide un identificador junto al ISBN cuando el interruptor está apagado', () => {
    expect(mapContractIssues([{ path: 'noIsbnReason', message: 'es obligatorio' }], false)).toEqual(
      [{ path: 'isbn', message: 'Indica un ISBN o marca que no tiene ISBN.' }],
    );
  });
});
