import { buildBookSearchText, type IsbnDifference } from '@bookvault/shared';
import mongoose, { type Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  bookDocumentSchema,
  ensureBookIndexes,
  type Book,
} from './books.model.js';
import {
  DuplicateIsbnError,
  createBookRepository,
  type BookRepository,
  type BookWriteInput,
} from './books.repository.js';

const now = new Date('2026-11-30T12:00:00Z');

let memory: MongoMemoryServer;
let connection: mongoose.Connection;
let model: Model<Book>;
let repository: BookRepository;

function bookInput(overrides: Partial<BookWriteInput> = {}): BookWriteInput {
  const title = overrides.title ?? 'El nombre de la rosa';
  const authors = overrides.authors ?? ['Umberto Eco'];
  const isbn13 = overrides.isbn13;

  return {
    title,
    authors,
    ...(isbn13 ? { isbn13 } : {}),
    searchText: buildBookSearchText({ title, authors, ...(isbn13 ? { isbn13 } : {}) }),
    validation: {
      status: 'verified',
      checkedAt: now,
      registryTitle: title,
      registryAuthors: authors,
      differences: [],
    },
    ...overrides,
  };
}

beforeAll(async () => {
  memory = await MongoMemoryServer.create();
  connection = mongoose.createConnection(memory.getUri());
  await connection.asPromise();
  model = connection.model<Book>('BookTest', bookDocumentSchema, 'books');
  await ensureBookIndexes(model);
  repository = createBookRepository(model);
}, 120_000);

afterAll(async () => {
  await connection.close();
  await memory.stop();
});

beforeEach(async () => {
  await model.deleteMany({});
});

describe('repositorio de libros', () => {
  it('crea un libro y lo devuelve con identidad y fechas', async () => {
    const created = await repository.create(bookInput({ isbn13: '9780306406157' }));

    expect(created.id).toMatch(/^[a-f\d]{24}$/i);
    expect(created).toMatchObject({
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      isbn13: '9780306406157',
      validation: { status: 'verified' },
    });
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toBeInstanceOf(Date);
    expect(created).not.toHaveProperty('searchText');

    await expect(repository.findById(created.id)).resolves.toEqual(created);
  });

  it('devuelve las diferencias como objetos planos al crear', async () => {
    const created = await repository.create(
      bookInput({
        validation: {
          status: 'mismatch',
          checkedAt: now,
          registryTitle: 'Pride and Prejudice',
          registryAuthors: ['Jane Austen'],
          differences: [
            {
              field: 'title',
              submitted: 'Orgullo y prejuicio',
              registry: 'Pride and Prejudice',
            } satisfies IsbnDifference,
          ],
        },
      }),
    );

    expect(created.validation).toEqual({
      status: 'mismatch',
      checkedAt: now,
      registryTitle: 'Pride and Prejudice',
      registryAuthors: ['Jane Austen'],
      differences: [
        {
          field: 'title',
          submitted: 'Orgullo y prejuicio',
          registry: 'Pride and Prejudice',
        },
      ],
    });
  });

  it('permite varios libros sin ISBN y rechaza el ISBN repetido', async () => {
    await repository.create(bookInput({ title: 'Libro uno', isbn13: undefined }));
    await repository.create(bookInput({ title: 'Libro dos', isbn13: undefined }));

    expect(await model.countDocuments({})).toBe(2);

    await repository.create(bookInput({ isbn13: '9780306406157' }));

    await expect(
      repository.create(bookInput({ isbn13: '9780306406157' })),
    ).rejects.toBeInstanceOf(DuplicateIsbnError);
    expect(await model.countDocuments({ isbn13: '9780306406157' })).toBe(1);
  });

  it('busca sin acentos, filtra por estado y ordena', async () => {
    await repository.create(
      bookInput({
        title: 'Cien años de soledad',
        authors: ['Gabriel García Márquez'],
      }),
    );
    await repository.create(
      bookInput({
        title: 'El nombre de la rosa',
        validation: {
          status: 'mismatch',
          checkedAt: now,
          registryTitle: 'El nombre de la rosa',
          registryAuthors: ['Umberto Eco'],
          differences: [
            {
              field: 'title',
              submitted: 'El nombre de la rosa',
              registry: 'El nombre de la rosa',
            } satisfies IsbnDifference,
          ],
        },
      }),
    );
    await repository.create(
      bookInput({ title: 'Rayuela', authors: ['Julio Cortázar'] }),
    );

    const accented = await repository.findPage({
      page: 1,
      limit: 20,
      q: 'MARQUEZ cien',
      sort: 'created_desc',
    });

    expect(accented.total).toBe(1);
    expect(accented.items[0]?.title).toBe('Cien años de soledad');

    const mismatched = await repository.findPage({
      page: 1,
      limit: 20,
      status: 'mismatch',
      sort: 'created_desc',
    });

    expect(mismatched.items.map((item) => item.title)).toEqual(['El nombre de la rosa']);

    const byTitle = await repository.findPage({
      page: 1,
      limit: 20,
      sort: 'title_asc',
    });

    expect(byTitle.items.map((item) => item.title)).toEqual([
      'Cien años de soledad',
      'El nombre de la rosa',
      'Rayuela',
    ]);
  });

  it('pagina y devuelve el total real', async () => {
    for (let index = 1; index <= 5; index += 1) {
      await repository.create(bookInput({ title: `Libro ${index}`, isbn13: undefined }));
    }

    const first = await repository.findPage({ page: 1, limit: 2, sort: 'created_asc' });
    const second = await repository.findPage({ page: 2, limit: 2, sort: 'created_asc' });

    expect(first.total).toBe(5);
    expect(first.items).toHaveLength(2);
    expect(first.items.map((item) => item.title)).toEqual(['Libro 1', 'Libro 2']);
    expect(second.items.map((item) => item.title)).toEqual(['Libro 3', 'Libro 4']);
  });

  it('encuentra por ISBN excluyendo el propio libro', async () => {
    const created = await repository.create(bookInput({ isbn13: '9780306406157' }));

    expect((await repository.findByIsbn('9780306406157'))?.id).toBe(created.id);
    expect(await repository.findByIsbn('9780306406157', created.id)).toBeNull();
    expect(await repository.findByIsbn('9780306406114')).toBeNull();
  });

  it('devuelve solo los ISBN de la lista que ya existen', async () => {
    await repository.create(bookInput({ title: 'Uno', isbn13: '9780306406157' }));
    await repository.create(bookInput({ title: 'Dos', isbn13: '9780306406119' }));
    await repository.create(bookInput({ title: 'Sin ISBN', isbn13: undefined }));

    const found = await repository.findExistingIsbns([
      '9780306406157',
      '9780306406119',
      '9780306406127',
    ]);

    expect(found.sort()).toEqual(['9780306406119', '9780306406157']);
    expect(await repository.findExistingIsbns([])).toEqual([]);
  });

  it('actualiza campos y hace $unset del ISBN al quitarlo', async () => {
    const created = await repository.create(bookInput({ isbn13: '9780306406157' }));

    const updated = await repository.update(created.id, {
      set: {
        title: 'Otro título',
        searchText: buildBookSearchText({ title: 'Otro título', authors: ['Umberto Eco'] }),
      },
      unset: ['isbn13', 'synopsis', 'publishedYear', 'publisher', 'coverUrl'],
    });

    expect(updated?.title).toBe('Otro título');
    expect(updated?.isbn13).toBeUndefined();
    expect(await model.countDocuments({ isbn13: { $exists: true } })).toBe(0);

    await repository.create(bookInput({ title: 'Con ISBN', isbn13: '9780306406157' }));

    await expect(
      repository.update(created.id, { set: { isbn13: '9780306406157' } }),
    ).rejects.toBeInstanceOf(DuplicateIsbnError);
  });

  it('borra y distingue un id inexistente', async () => {
    const created = await repository.create(bookInput());

    await expect(repository.delete(created.id)).resolves.toBe(true);
    await expect(repository.delete(created.id)).resolves.toBe(false);
    await expect(repository.findById(created.id)).resolves.toBeNull();
  });

  it('crea el índice único parcial y los índices de consulta', async () => {
    const indexes = await model.collection.indexes();

    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { isbn13: 1 },
          unique: true,
          partialFilterExpression: { isbn13: { $type: 'string' } },
        }),
        expect.objectContaining({ key: { createdAt: -1, _id: -1 } }),
        expect.objectContaining({ key: { 'validation.status': 1, createdAt: -1 } }),
      ]),
    );
  });
});
