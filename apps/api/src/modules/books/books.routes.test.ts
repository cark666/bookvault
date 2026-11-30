import type {
  Book,
  BookListQuery,
  BookListResponse,
  BookSummary,
  BookUpdateRequest,
} from '@bookvault/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../app.js';
import { AppError } from '../../shared/errors.js';
import type { BooksService } from './books.service.js';

const checkDb = () => Promise.resolve(true);

const now = '2026-11-30T12:00:00.000Z';

const book: Book = {
  id: '65f2b1c3d4e5f60718293a4b',
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  isbn13: '9780306406157',
  validation: {
    status: 'verified',
    checkedAt: now,
    registryTitle: 'El nombre de la rosa',
    registryAuthors: ['Umberto Eco'],
    differences: [],
  },
  createdAt: now,
  updatedAt: now,
};

const summary: BookSummary = {
  id: book.id,
  title: book.title,
  authors: book.authors,
  isbn13: book.isbn13,
  validation: { status: 'verified' },
  createdAt: now,
  updatedAt: now,
};

const page: BookListResponse = {
  data: [summary],
  meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
};

interface FakeCalls {
  create: Array<unknown>;
  list: BookListQuery[];
  findById: string[];
  update: Array<{ id: string; body: BookUpdateRequest }>;
  delete: string[];
}

function fakeService(overrides: Partial<BooksService> = {}): {
  service: BooksService;
  calls: FakeCalls;
} {
  const calls: FakeCalls = { create: [], list: [], findById: [], update: [], delete: [] };

  const service: BooksService = {
    create: async (body) => {
      calls.create.push(body);

      return book;
    },
    list: async (query) => {
      calls.list.push(query);

      return page;
    },
    findById: async (id) => {
      calls.findById.push(id);

      return book;
    },
    update: async (id, body) => {
      calls.update.push({ id, body });

      return book;
    },
    delete: async (id) => {
      calls.delete.push(id);
    },
    ...overrides,
  };

  return { service, calls };
}

describe('rutas de libros', () => {
  it('crea un libro y responde 201 con el sobre data', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).post('/api/books').send({
      title: 'El nombre de la rosa',
      isbn: '9780306406157',
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ data: book });
    expect(calls.create[0]).toEqual({
      title: 'El nombre de la rosa',
      authors: [],
      isbn: '9780306406157',
    });
  });

  it('rechaza un alta inválida sin llamar al service', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).post('/api/books').send({ title: 'Sin ISBN' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(calls.create).toEqual([]);
  });

  it('lista con la query validada', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).get(
      '/api/books?page=2&limit=5&q=eco&sort=title_asc',
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual(page);
    expect(calls.list[0]).toEqual({
      page: 2,
      limit: 5,
      q: 'eco',
      sort: 'title_asc',
    });
  });

  it('rechaza una query fuera de rango sin llamar al service', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).get('/api/books?page=0');

    expect(response.status).toBe(400);
    expect(calls.list).toEqual([]);
  });

  it('devuelve la ficha de un libro', async () => {
    const { service } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).get(`/api/books/${book.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: book });
  });

  it('rechaza un id inválido sin consultar el service', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).get('/api/books/no-es-un-id');

    expect(response.status).toBe(400);
    expect(calls.findById).toEqual([]);
  });

  it('traduce book_not_found a 404', async () => {
    const { service } = fakeService({
      findById: async () => {
        throw new AppError('book_not_found', 404, 'El libro no existe');
      },
    });
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).get(`/api/books/${book.id}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'book_not_found', message: 'El libro no existe' },
    });
  });

  it('no monta /api/books si el service no está inyectado', async () => {
    const app = createApp({ checkDb });

    const response = await request(app).get('/api/books');

    expect(response.status).toBe(404);
  });

  it('edita un libro con PATCH parcial', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app)
      .patch(`/api/books/${book.id}`)
      .send({ title: 'Otro título' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: book });
    expect(calls.update).toEqual([{ id: book.id, body: { title: 'Otro título' } }]);
  });

  it('rechaza un PATCH vacío, un id inválido o quitar el ISBN sin motivo', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const empty = await request(app).patch(`/api/books/${book.id}`).send({});
    const badId = await request(app).patch('/api/books/abc').send({ title: 'Otro' });
    const noReason = await request(app)
      .patch(`/api/books/${book.id}`)
      .send({ isbn: null });

    expect(empty.status).toBe(400);
    expect(badId.status).toBe(400);
    expect(noReason.status).toBe(400);
    expect(calls.update).toEqual([]);
  });

  it('traduce isbn_exists e invalid_isbn del PATCH', async () => {
    const conflict = fakeService({
      update: async () => {
        throw new AppError('isbn_exists', 409, 'Ya existe un libro con ese ISBN');
      },
    });
    const invalid = fakeService({
      update: async () => {
        throw new AppError('invalid_isbn', 400, 'El ISBN no es válido');
      },
    });

    const conflictResponse = await request(
      createApp({ checkDb, booksService: conflict.service }),
    )
      .patch(`/api/books/${book.id}`)
      .send({ title: 'Otro' });
    const invalidResponse = await request(
      createApp({ checkDb, booksService: invalid.service }),
    )
      .patch(`/api/books/${book.id}`)
      .send({ isbn: '9780306406157' });

    expect(conflictResponse.status).toBe(409);
    expect(conflictResponse.body.error.code).toBe('isbn_exists');
    expect(invalidResponse.status).toBe(400);
    expect(invalidResponse.body.error.code).toBe('invalid_isbn');
  });

  it('borra un libro y responde 204 sin cuerpo', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).delete(`/api/books/${book.id}`);

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(calls.delete).toEqual([book.id]);
  });

  it('no consulta el service si el id del borrado es inválido', async () => {
    const { service, calls } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).delete('/api/books/abc');

    expect(response.status).toBe(400);
    expect(calls.delete).toEqual([]);
  });

  it('traduce book_not_found al borrar', async () => {
    const { service } = fakeService({
      delete: async () => {
        throw new AppError('book_not_found', 404, 'El libro no existe');
      },
    });
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).delete(`/api/books/${book.id}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('book_not_found');
  });

  it('mantiene /health intacto', async () => {
    const { service } = fakeService();
    const app = createApp({ checkDb, booksService: service });

    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
  });
});
