import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, INVALID_RESPONSE } from '../../lib/api-error';
import { httpJson } from '../../lib/http';
import { createBook, listBooks, deleteBook, getBook, updateBook, validateIsbn } from './books.api';

vi.mock('../../lib/http', () => ({ httpJson: vi.fn() }));

const mockedHttp = vi.mocked(httpJson);

const validResponse = {
  data: [],
  meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
};

afterEach(() => {
  mockedHttp.mockReset();
});

describe('listBooks', () => {
  it('serializa la paginación y el orden por defecto', async () => {
    mockedHttp.mockResolvedValue(validResponse);

    await listBooks({ page: 1, limit: 20, sort: 'created_desc' });

    expect(mockedHttp).toHaveBeenCalledWith('/api/books?page=1&limit=20&sort=created_desc', {
      signal: undefined,
    });
  });

  it('añade búsqueda y estado cuando existen', async () => {
    mockedHttp.mockResolvedValue(validResponse);

    await listBooks({ page: 2, limit: 20, sort: 'title_asc', q: 'dune', status: 'verified' });

    expect(mockedHttp).toHaveBeenCalledWith(
      '/api/books?page=2&limit=20&sort=title_asc&q=dune&status=verified',
      { signal: undefined },
    );
  });

  it('devuelve la respuesta validada', async () => {
    mockedHttp.mockResolvedValue(validResponse);

    await expect(listBooks({ page: 1, limit: 20, sort: 'created_desc' })).resolves.toEqual(
      validResponse,
    );
  });

  it('trata una respuesta fuera de contrato como error genérico', async () => {
    mockedHttp.mockResolvedValue({ data: 'no es una lista' });

    await expect(listBooks({ page: 1, limit: 20, sort: 'created_desc' })).rejects.toMatchObject({
      code: INVALID_RESPONSE,
    });
  });

  it('propaga el error HTTP sin envolverlo', async () => {
    mockedHttp.mockRejectedValue(new ApiError('too_many_requests', 429));

    await expect(listBooks({ page: 1, limit: 20, sort: 'created_desc' })).rejects.toMatchObject({
      code: 'too_many_requests',
      status: 429,
    });
  });
});

describe('deleteBook', () => {
  it('envía un DELETE y no espera cuerpo', async () => {
    mockedHttp.mockResolvedValue(null);

    await expect(deleteBook('507f1f77bcf86cd799439011')).resolves.toBeUndefined();
    expect(mockedHttp).toHaveBeenCalledWith('/api/books/507f1f77bcf86cd799439011', {
      method: 'DELETE',
      signal: undefined,
    });
  });

  it('propaga el error del contrato', async () => {
    mockedHttp.mockRejectedValue(new ApiError('book_not_found', 404));

    await expect(deleteBook('507f1f77bcf86cd799439011')).rejects.toMatchObject({
      code: 'book_not_found',
      status: 404,
    });
  });
});

describe('validateIsbn', () => {
  const request = {
    isbn: '9780306406157',
    title: 'Dune',
    authors: ['Frank Herbert'],
  };

  const verified = {
    status: 'verified' as const,
    isbn13: '9780306406157',
    registryTitle: 'Dune',
    registryAuthors: ['Frank Herbert'],
    differences: [],
    candidates: [],
    checkedAt: '2026-12-01T10:00:00.000Z',
  };

  it('envía el cuerpo a la API y devuelve la respuesta validada', async () => {
    mockedHttp.mockResolvedValue(verified);

    await expect(validateIsbn(request)).resolves.toEqual(verified);
    expect(mockedHttp).toHaveBeenCalledWith('/api/isbn/validate', {
      method: 'POST',
      body: request,
      signal: undefined,
      acceptStatuses: [404],
    });
  });

  it('acepta el 404 de not_found como resultado válido', async () => {
    const notFound = {
      status: 'not_found' as const,
      isbn13: '9798630000002',
      candidates: [],
      checkedAt: '2026-12-01T10:00:00.000Z',
    };
    mockedHttp.mockResolvedValue(notFound);

    await expect(validateIsbn({ ...request, isbn: '9798630000002' })).resolves.toEqual(notFound);
  });

  it('trata una respuesta fuera de contrato como error genérico', async () => {
    mockedHttp.mockResolvedValue({ status: 'verified' });

    await expect(validateIsbn(request)).rejects.toMatchObject({ code: INVALID_RESPONSE });
  });

  it('propaga el error del contrato sin envolverlo', async () => {
    mockedHttp.mockRejectedValue(new ApiError('providers_unavailable', 503));

    await expect(validateIsbn(request)).rejects.toMatchObject({
      code: 'providers_unavailable',
      status: 503,
    });
  });
});

describe('getBook', () => {
  it('pide la ficha por id', async () => {
    mockedHttp.mockRejectedValue(new ApiError('book_not_found', 404));

    await expect(getBook('507f1f77bcf86cd799439011')).rejects.toMatchObject({
      code: 'book_not_found',
    });
    expect(mockedHttp).toHaveBeenCalledWith('/api/books/507f1f77bcf86cd799439011', {
      signal: undefined,
    });
  });

  it('trata un sobre inválido como respuesta fuera de contrato', async () => {
    mockedHttp.mockResolvedValue({ data: 'no es un libro' });

    await expect(getBook('507f1f77bcf86cd799439011')).rejects.toMatchObject({
      code: INVALID_RESPONSE,
    });
  });
});

const savedBook = {
  id: '507f1f77bcf86cd799439011',
  title: 'Dune',
  authors: ['Frank Herbert'],
  validation: { status: 'not_found' as const, checkedAt: '2026-12-01T10:00:00.000Z' },
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

describe('createBook', () => {
  it('envía el alta y devuelve la ficha validada', async () => {
    mockedHttp.mockResolvedValue({ data: savedBook });

    await expect(createBook({ title: 'Dune', authors: [] })).resolves.toMatchObject({
      id: savedBook.id,
      title: 'Dune',
    });
    expect(mockedHttp).toHaveBeenCalledWith('/api/books', {
      method: 'POST',
      body: { title: 'Dune', authors: [] },
      signal: undefined,
    });
  });

  it('propaga el ISBN duplicado sin envolverlo', async () => {
    mockedHttp.mockRejectedValue(new ApiError('isbn_exists', 409));

    await expect(createBook({ title: 'Dune', authors: [] })).rejects.toMatchObject({
      code: 'isbn_exists',
      status: 409,
    });
  });

  it('trata una respuesta fuera de contrato como error genérico', async () => {
    mockedHttp.mockResolvedValue({ data: { id: 'x' } });

    await expect(createBook({ title: 'Dune', authors: [] })).rejects.toMatchObject({
      code: INVALID_RESPONSE,
    });
  });
});

describe('updateBook', () => {
  it('envía solo el diff con PATCH', async () => {
    mockedHttp.mockResolvedValue({ data: { ...savedBook, title: 'Dune Messiah' } });

    await expect(
      updateBook('507f1f77bcf86cd799439011', { title: 'Dune Messiah' }),
    ).resolves.toMatchObject({ title: 'Dune Messiah' });
    expect(mockedHttp).toHaveBeenCalledWith('/api/books/507f1f77bcf86cd799439011', {
      method: 'PATCH',
      body: { title: 'Dune Messiah' },
      signal: undefined,
    });
  });

  it('propaga el 404 del libro inexistente', async () => {
    mockedHttp.mockRejectedValue(new ApiError('book_not_found', 404));

    await expect(updateBook('507f1f77bcf86cd799439011', { title: 'X' })).rejects.toMatchObject({
      code: 'book_not_found',
    });
  });
});
