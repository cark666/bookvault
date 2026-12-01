import type {
  BookCreateRequest,
  IsbnValidateRequest,
  IsbnValidateResponse,
} from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import { AppError } from '../../shared/errors.js';
import type {
  IsbnLookupResult,
  IsbnValidationResult,
  IsbnValidationService,
} from '../isbn/isbn.service.js';
import type {
  BookPage,
  BookPageQuery,
  BookRecord,
  BookRepository,
  BookUpdateInput,
  BookWriteInput,
} from './books.repository.js';
import { DuplicateIsbnError } from './books.repository.js';
import { createBooksService, toBook } from './books.service.js';

const now = new Date('2026-11-30T12:00:00.000Z');
const isbn13 = '9780306406157';

const matchResult: IsbnValidateResponse = {
  status: 'verified',
  isbn13,
  registryTitle: 'El nombre de la rosa',
  registryAuthors: ['Umberto Eco'],
  registrySynopsis: 'Un monasterio y un crimen.',
  differences: [],
  candidates: [],
  checkedAt: now.toISOString(),
};

const request: BookCreateRequest = {
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  isbn: '0-306-40615-2',
  publishedYear: 1980,
  publisher: 'Bompiani',
};

class FakeRepository implements BookRepository {
  readonly created: BookWriteInput[] = [];
  readonly isbnChecks: Array<{ isbn13: string; excludeId?: string }> = [];
  readonly updates: Array<{ id: string; input: BookUpdateInput }> = [];
  existing: BookRecord | null = null;
  current: BookRecord | null = null;
  updateResult: BookRecord | null = null;
  deleteResult = false;
  readonly deleted: string[] = [];
  duplicate = false;

  async create(input: BookWriteInput): Promise<BookRecord> {
    if (this.duplicate) {
      throw new DuplicateIsbnError();
    }

    this.created.push(input);

    return recordFrom(input);
  }

  async findById(id: string): Promise<BookRecord | null> {
    return this.current?.id === id ? this.current : null;
  }

  async findByIsbn(isbn13ToCheck: string, excludeId?: string): Promise<BookRecord | null> {
    this.isbnChecks.push({
      isbn13: isbn13ToCheck,
      ...(excludeId ? { excludeId } : {}),
    });

    return this.existing;
  }

  async findExistingIsbns(_isbns: string[]): Promise<string[]> {
    return [];
  }

  async findPage(_query: BookPageQuery): Promise<BookPage> {
    return { items: [], total: 0 };
  }

  async update(id: string, input: BookUpdateInput): Promise<BookRecord | null> {
    if (this.duplicate) {
      throw new DuplicateIsbnError();
    }

    this.updates.push({ id, input });

    return this.updateResult;
  }

  async delete(_id: string): Promise<boolean> {
    this.deleted.push(_id);

    return this.deleteResult;
  }
}

function recordFrom(input: BookWriteInput): BookRecord {
  return {
    id: '65f2b1c3d4e5f60718293a4b',
    title: input.title,
    authors: input.authors,
    ...(input.synopsis ? { synopsis: input.synopsis } : {}),
    ...(input.isbn13 ? { isbn13: input.isbn13 } : {}),
    ...(input.publishedYear !== undefined ? { publishedYear: input.publishedYear } : {}),
    ...(input.publisher ? { publisher: input.publisher } : {}),
    ...(input.coverUrl ? { coverUrl: input.coverUrl } : {}),
    validation: input.validation,
    ...(input.isSelfPublished !== undefined
      ? { isSelfPublished: input.isSelfPublished }
      : {}),
    ...(input.noIsbnReason ? { noIsbnReason: input.noIsbnReason } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

class FakeIsbnService implements IsbnValidationService {
  readonly calls: IsbnValidateRequest[] = [];
  result: IsbnValidationResult = matchResult;

  async validate(requestToValidate: IsbnValidateRequest): Promise<IsbnValidationResult> {
    this.calls.push(requestToValidate);

    return this.result;
  }

  async lookup(_isbn13: string): Promise<IsbnLookupResult> {
    return { status: 'not_found', records: [], degraded: false };
  }
}

function serviceWith(repository: FakeRepository, isbnService: FakeIsbnService) {
  return createBooksService({ repository, isbnService, now: () => now });
}

describe('service de libros: alta', () => {
  it('guarda verified con el registro y toma la sinopsis del proveedor', async () => {
    const repository = new FakeRepository();
    const isbnService = new FakeIsbnService();
    const service = serviceWith(repository, isbnService);

    const book = await service.create(request);

    expect(isbnService.calls[0]).toEqual({
      isbn: '0-306-40615-2',
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      publishedYear: 1980,
      publisher: 'Bompiani',
    });
    expect(repository.isbnChecks).toEqual([{ isbn13 }]);
    expect(repository.created[0]).toMatchObject({
      isbn13,
      synopsis: 'Un monasterio y un crimen.',
      searchText: 'el nombre de la rosa umberto eco 9780306406157',
      validation: {
        status: 'verified',
        checkedAt: now,
        registryTitle: 'El nombre de la rosa',
        registryAuthors: ['Umberto Eco'],
      },
    });
    expect(book).toMatchObject({
      id: '65f2b1c3d4e5f60718293a4b',
      isbn13,
      synopsis: 'Un monasterio y un crimen.',
      validation: { status: 'verified', checkedAt: now.toISOString() },
      createdAt: now.toISOString(),
    });
  });

  it('respeta la sinopsis enviada por el cliente y limpia el HTML del título', async () => {
    const repository = new FakeRepository();
    const service = serviceWith(repository, new FakeIsbnService());

    await service.create({
      ...request,
      title: '<b>La sombra</b> del viento',
      synopsis: '<p>Una historia &amp; un misterio.</p>',
    });

    expect(repository.created[0]?.title).toBe('La sombra del viento');
    expect(repository.created[0]?.synopsis).toBe('Una historia & un misterio.');
    expect(repository.created[0]?.searchText).toBe(
      'la sombra del viento umberto eco 9780306406157',
    );
  });

  it('guarda mismatch con las diferencias y sin sinopsis', async () => {
    const isbnService = new FakeIsbnService();
    isbnService.result = {
      status: 'mismatch',
      isbn13,
      registryTitle: 'Otro título',
      registryAuthors: ['Otra autora'],
      differences: [{ field: 'title', submitted: 'El nombre de la rosa', registry: 'Otro título' }],
      candidates: [],
      checkedAt: now.toISOString(),
    };
    const repository = new FakeRepository();
    const service = serviceWith(repository, isbnService);

    await service.create(request);

    expect(repository.created[0]?.validation).toEqual({
      status: 'mismatch',
      checkedAt: now,
      registryTitle: 'Otro título',
      registryAuthors: ['Otra autora'],
      differences: [
        { field: 'title', submitted: 'El nombre de la rosa', registry: 'Otro título' },
      ],
    });
    expect(repository.created[0]?.synopsis).toBeUndefined();
  });

  it('guarda not_found sin registro y sin consultar datos del cliente', async () => {
    const isbnService = new FakeIsbnService();
    isbnService.result = {
      status: 'not_found',
      isbn13,
      candidates: [],
      checkedAt: now.toISOString(),
    };
    const repository = new FakeRepository();
    const service = serviceWith(repository, isbnService);

    const book = await service.create(request);

    expect(repository.created[0]?.validation).toEqual({
      status: 'not_found',
      checkedAt: now,
    });
    expect(book.validation).toEqual({
      status: 'not_found',
      checkedAt: now.toISOString(),
    });
  });

  it('guarda no_isbn con motivo, marca y sin consultar proveedores', async () => {
    const repository = new FakeRepository();
    const isbnService = new FakeIsbnService();
    const service = serviceWith(repository, isbnService);

    const book = await service.create({
      title: 'Libro antiguo',
      authors: [],
      noIsbnReason: 'old',
    });

    expect(isbnService.calls).toEqual([]);
    expect(repository.created[0]).toMatchObject({
      validation: { status: 'no_isbn', checkedAt: now },
      isSelfPublished: true,
      noIsbnReason: 'old',
      searchText: 'libro antiguo',
    });
    expect(book.isSelfPublished).toBe(true);
    expect(book.noIsbnReason).toBe('old');
  });

  it('rechaza un checksum inválido sin consultar ni escribir', async () => {
    const repository = new FakeRepository();
    const isbnService = new FakeIsbnService();
    const service = serviceWith(repository, isbnService);

    await expect(service.create({ ...request, isbn: '9780306406158' })).rejects.toMatchObject({
      code: 'invalid_isbn',
      statusCode: 400,
    });
    expect(repository.created).toEqual([]);
    expect(isbnService.calls).toEqual([]);
  });

  it('rechaza providers_unavailable con 503 sin escribir', async () => {
    const repository = new FakeRepository();
    const isbnService = new FakeIsbnService();
    isbnService.result = { status: 'providers_unavailable' };
    const service = serviceWith(repository, isbnService);

    await expect(service.create(request)).rejects.toMatchObject({
      code: 'providers_unavailable',
      statusCode: 503,
    });
    expect(repository.created).toEqual([]);
  });

  it('rechaza un ISBN existente antes de consultar proveedores', async () => {
    const repository = new FakeRepository();
    repository.existing = recordFrom({
      title: 'Otro',
      authors: [],
      isbn13,
      searchText: 'otro',
      validation: { status: 'not_found', checkedAt: now },
    });
    const isbnService = new FakeIsbnService();
    const service = serviceWith(repository, isbnService);

    await expect(service.create(request)).rejects.toMatchObject({
      code: 'isbn_exists',
      statusCode: 409,
    });
    expect(isbnService.calls).toEqual([]);
    expect(repository.created).toEqual([]);
  });

  it('traduce la clave duplicada del índice a isbn_exists', async () => {
    const repository = new FakeRepository();
    repository.duplicate = true;
    const service = serviceWith(repository, new FakeIsbnService());

    await expect(service.create(request)).rejects.toBeInstanceOf(AppError);
    await expect(service.create(request)).rejects.toMatchObject({
      code: 'isbn_exists',
      statusCode: 409,
    });
  });

  it('rechaza un título que queda vacío después de limpiar el HTML', async () => {
    const repository = new FakeRepository();
    const service = serviceWith(repository, new FakeIsbnService());

    await expect(
      service.create({ ...request, title: '<b></b>' }),
    ).rejects.toMatchObject({ code: 'validation_error', statusCode: 400 });
    expect(repository.created).toEqual([]);
  });
});

describe('toBook', () => {
  it('devuelve solo los campos guardados, sin searchText ni Date', () => {
    const book = toBook(
      recordFrom({
        title: 'Libro',
        authors: [],
        isbn13,
        searchText: 'libro',
        validation: {
          status: 'verified',
          checkedAt: now,
          registryTitle: 'Libro',
          registryAuthors: ['Autora'],
          differences: [],
        },
      }),
    );

    expect(book).not.toHaveProperty('searchText');
    expect(book.createdAt).toBe(now.toISOString());
    expect(book.validation.checkedAt).toBe(now.toISOString());
  });
});

const bookId = '65f2b1c3d4e5f60718293a4b';
const newIsbn13 = '9780306406164';

function storedBook(overrides: Partial<BookRecord> = {}): BookRecord {
  return {
    id: bookId,
    title: 'El nombre de la rosa',
    authors: ['Umberto Eco'],
    isbn13,
    synopsis: 'Sinopsis anterior.',
    publishedYear: 1980,
    publisher: 'Bompiani',
    validation: {
      status: 'verified',
      checkedAt: now,
      registryTitle: 'El nombre de la rosa',
      registryAuthors: ['Umberto Eco'],
      differences: [],
    },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('service de libros: edición', () => {
  it('recalcula el estado al cambiar el título sin llamar a proveedores', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    repository.updateResult = storedBook({
      title: 'La sombra del viento',
      validation: {
        status: 'mismatch',
        checkedAt: now,
        registryTitle: 'El nombre de la rosa',
        registryAuthors: ['Umberto Eco'],
        differences: [
          {
            field: 'title',
            submitted: 'La sombra del viento',
            registry: 'El nombre de la rosa',
          },
        ],
      },
    });
    const isbnService = new FakeIsbnService();
    const service = serviceWith(repository, isbnService);

    const book = await service.update(bookId, { title: 'La sombra del viento' });

    expect(isbnService.calls).toEqual([]);
    expect(repository.updates[0]?.input.set).toMatchObject({
      title: 'La sombra del viento',
      validation: { status: 'mismatch', checkedAt: now },
      searchText: 'la sombra del viento umberto eco 9780306406157',
    });
    expect(repository.updates[0]?.input.set).not.toHaveProperty('isbn13');
    expect(book.title).toBe('La sombra del viento');
  });

  it('revalida al cambiar el ISBN y usa la sinopsis nueva del registro', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    repository.updateResult = storedBook({ isbn13: newIsbn13 });
    const isbnService = new FakeIsbnService();
    isbnService.result = {
      status: 'verified',
      isbn13: newIsbn13,
      registryTitle: 'Título nuevo',
      registryAuthors: ['Autora nueva'],
      registrySynopsis: 'Sinopsis nueva.',
      differences: [],
      candidates: [],
      checkedAt: now.toISOString(),
    };
    const service = serviceWith(repository, isbnService);

    await service.update(bookId, { isbn: newIsbn13 });

    expect(repository.isbnChecks).toEqual([{ isbn13: newIsbn13, excludeId: bookId }]);
    expect(isbnService.calls[0]).toEqual({
      isbn: newIsbn13,
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      publishedYear: 1980,
      publisher: 'Bompiani',
    });

    const input = repository.updates[0]?.input;

    expect(input?.set.isbn13).toBe(newIsbn13);
    expect(input?.set.synopsis).toBe('Sinopsis nueva.');
    expect(input?.set.validation).toMatchObject({
      status: 'verified',
      registryTitle: 'Título nuevo',
      registrySynopsis: 'Sinopsis nueva.',
    });
    expect(input?.unset).toEqual(
      expect.arrayContaining(['noIsbnReason', 'isSelfPublished']),
    );
  });

  it('respeta la sinopsis enviada al cambiar el ISBN', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    repository.updateResult = storedBook();
    const isbnService = new FakeIsbnService();
    isbnService.result = {
      status: 'verified',
      isbn13: newIsbn13,
      registryTitle: 'Título nuevo',
      registryAuthors: ['Autora nueva'],
      registrySynopsis: 'Sinopsis del registro.',
      differences: [],
      candidates: [],
      checkedAt: now.toISOString(),
    };
    const service = serviceWith(repository, isbnService);

    await service.update(bookId, { isbn: newIsbn13, synopsis: 'Sinopsis escrita.' });

    expect(repository.updates[0]?.input.set.synopsis).toBe('Sinopsis escrita.');
  });

  it('considera el mismo ISBN si solo cambia el formato', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    repository.updateResult = storedBook();
    const isbnService = new FakeIsbnService();
    const service = serviceWith(repository, isbnService);

    await service.update(bookId, { isbn: '0-306-40615-2' });

    expect(isbnService.calls).toEqual([]);
    expect(repository.updates[0]?.input.set).not.toHaveProperty('isbn13');
    expect(repository.updates[0]?.input.unset ?? []).not.toContain('isbn13');
  });

  it('quita el ISBN con motivo y conserva la sinopsis del libro', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    repository.updateResult = storedBook({
      isbn13: undefined,
      isSelfPublished: true,
      noIsbnReason: 'old',
      validation: { status: 'no_isbn', checkedAt: now },
    });
    const service = serviceWith(repository, new FakeIsbnService());

    await service.update(bookId, { isbn: null, noIsbnReason: 'old' });

    const input = repository.updates[0]?.input;

    expect(input?.set).not.toHaveProperty('isbn13');
    expect(input?.unset).toContain('isbn13');
    expect(input?.set.validation).toEqual({ status: 'no_isbn', checkedAt: now });
    expect(input?.set.noIsbnReason).toBe('old');
    expect(input?.set.isSelfPublished).toBe(true);
    expect(input?.set.synopsis).toBe('Sinopsis anterior.');
  });

  it('vacía la sinopsis y el año con null', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    repository.updateResult = storedBook({ synopsis: undefined, publishedYear: undefined });
    const service = serviceWith(repository, new FakeIsbnService());

    await service.update(bookId, { synopsis: null, publishedYear: null });

    const input = repository.updates[0]?.input;

    expect(input?.set).not.toHaveProperty('synopsis');
    expect(input?.set).not.toHaveProperty('publishedYear');
    expect(input?.unset).toEqual(
      expect.arrayContaining(['synopsis', 'publishedYear']),
    );
    expect(input?.set).not.toHaveProperty('validation');
  });

  it('rechaza un ISBN con checksum inválido sin escribir', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    const service = serviceWith(repository, new FakeIsbnService());

    await expect(service.update(bookId, { isbn: '123' })).rejects.toMatchObject({
      code: 'invalid_isbn',
      statusCode: 400,
    });
    expect(repository.updates).toEqual([]);
  });

  it('devuelve book_not_found si el libro no existe', async () => {
    const repository = new FakeRepository();
    const service = serviceWith(repository, new FakeIsbnService());

    await expect(service.update(bookId, { title: 'Otro' })).rejects.toMatchObject({
      code: 'book_not_found',
      statusCode: 404,
    });
  });

  it('rechaza un ISBN que pertenece a otro libro antes de revalidar', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    repository.existing = storedBook({
      id: '65f2b1c3d4e5f60718293a4c',
      isbn13: newIsbn13,
    });
    const isbnService = new FakeIsbnService();
    const service = serviceWith(repository, isbnService);

    await expect(service.update(bookId, { isbn: newIsbn13 })).rejects.toMatchObject({
      code: 'isbn_exists',
      statusCode: 409,
    });
    expect(isbnService.calls).toEqual([]);
    expect(repository.updates).toEqual([]);
  });

  it('no guarda si los proveedores están caídos al cambiar el ISBN', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    const isbnService = new FakeIsbnService();
    isbnService.result = { status: 'providers_unavailable' };
    const service = serviceWith(repository, isbnService);

    await expect(service.update(bookId, { isbn: newIsbn13 })).rejects.toMatchObject({
      code: 'providers_unavailable',
      statusCode: 503,
    });
    expect(repository.updates).toEqual([]);
  });

  it('traduce la clave duplicada del índice al editar', async () => {
    const repository = new FakeRepository();
    repository.current = storedBook();
    repository.duplicate = true;
    const service = serviceWith(repository, new FakeIsbnService());

    await expect(service.update(bookId, { title: 'Otro' })).rejects.toMatchObject({
      code: 'isbn_exists',
      statusCode: 409,
    });
  });
});

describe('service de libros: borrado', () => {
  it('borra un libro existente sin llamar al módulo ISBN', async () => {
    const repository = new FakeRepository();
    repository.deleteResult = true;
    const isbnService = new FakeIsbnService();
    const service = serviceWith(repository, isbnService);

    await service.delete(bookId);

    expect(repository.deleted).toEqual([bookId]);
    expect(isbnService.calls).toEqual([]);
  });

  it('devuelve book_not_found si el libro ya no existe', async () => {
    const repository = new FakeRepository();
    const service = serviceWith(repository, new FakeIsbnService());

    await expect(service.delete(bookId)).rejects.toMatchObject({
      code: 'book_not_found',
      statusCode: 404,
    });
  });
});
