import { describe, expect, it } from 'vitest';

import type { BookFormValues } from './form/form-values';
import { isCheckStale, isbnCheckPayload, isbnSignature } from './use-isbn-check';

const values: BookFormValues = {
  title: 'Dune',
  authors: ['Frank Herbert'],
  synopsis: '',
  isbn: '978-0-306-40615-7',
  publisher: '',
  coverUrl: '',
};

function snapshotOf(input: BookFormValues) {
  const snapshot = isbnCheckPayload(input);

  if (!snapshot) {
    throw new Error('Se esperaba un cuerpo de comprobación');
  }

  return snapshot;
}

describe('isbnCheckPayload', () => {
  it('exige título e ISBN antes de comprobar', () => {
    expect(isbnCheckPayload({ ...values, title: '   ' })).toBeNull();
    expect(isbnCheckPayload({ ...values, isbn: '' })).toBeNull();
    expect(isbnCheckPayload({ ...values, isbn: undefined })).toBeNull();
  });

  it('recorta el texto, descarta autorías vacías y omite opcionales vacíos', () => {
    expect(
      isbnCheckPayload({
        ...values,
        title: ' Dune ',
        authors: [' Frank Herbert ', '  '],
        publisher: ' Chilton ',
        publishedYear: 1965,
      }),
    ).toEqual({
      isbn: '978-0-306-40615-7',
      title: 'Dune',
      authors: ['Frank Herbert'],
      publisher: 'Chilton',
      publishedYear: 1965,
    });
  });

  it('omite un año que no es un número entero', () => {
    const payload = isbnCheckPayload({ ...values, publishedYear: Number.NaN });

    expect(payload).not.toBeNull();
    expect(payload).not.toHaveProperty('publishedYear');
  });
});

describe('isbnSignature', () => {
  it('ignora guiones, espacios y mayúsculas', () => {
    expect(isbnSignature('978-0-306-40615-7')).toBe('9780306406157');
    expect(isbnSignature('978 0306406157')).toBe('9780306406157');
    expect(isbnSignature('030640615x')).toBe('030640615X');
    expect(isbnSignature(undefined)).toBe('');
  });
});

describe('isCheckStale', () => {
  it('no marca obsoleto si los datos comprobados no cambian', () => {
    expect(isCheckStale(snapshotOf(values), values)).toBe(false);
  });

  it('acepta el mismo ISBN con otros separadores', () => {
    expect(isCheckStale(snapshotOf(values), { ...values, isbn: '9780306406157' })).toBe(false);
  });

  it('marca obsoleto si cambia cualquier dato comprobado', () => {
    const snapshot = snapshotOf(values);

    expect(isCheckStale(snapshot, { ...values, isbn: '9780306406158' })).toBe(true);
    expect(isCheckStale(snapshot, { ...values, title: 'Dune Messiah' })).toBe(true);
    expect(isCheckStale(snapshot, { ...values, authors: ['Brian Herbert'] })).toBe(true);
    expect(isCheckStale(snapshot, { ...values, publisher: 'Chilton' })).toBe(true);
    expect(isCheckStale(snapshot, { ...values, publishedYear: 1965 })).toBe(true);
  });

  it('ignora autorías vacías al comparar', () => {
    const snapshot = snapshotOf({ ...values, authors: [] });

    expect(isCheckStale(snapshot, { ...values, authors: [' ', ''] })).toBe(false);
  });
});
