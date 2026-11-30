import {
  buildBookSearchText,
  buildPaginationMeta,
  normalizeIsbn,
  normalizeSynopsisText,
  recalculateValidation,
  sanitizePlainText,
  type Book,
  type BookCreateRequest,
  type BookListQuery,
  type BookListResponse,
  type BookSummary,
  type BookUpdateRequest,
} from '@bookvault/shared';

import { AppError } from '../../shared/errors.js';
import type { IsbnValidationService } from '../isbn/isbn.service.js';
import {
  DuplicateIsbnError,
  type BookRecord,
  type BookRepository,
  type BookValidationRecord,
  type BookWriteInput,
  type UnsettableBookField,
} from './books.repository.js';

export interface BooksService {
  create(request: BookCreateRequest): Promise<Book>;
  list(query: BookListQuery): Promise<BookListResponse>;
  findById(id: string): Promise<Book>;
  update(id: string, request: BookUpdateRequest): Promise<Book>;
  delete(id: string): Promise<void>;
}

export interface BooksServiceOptions {
  repository: BookRepository;
  isbnService: IsbnValidationService;
  now?: () => Date;
}

function validationError(message: string): AppError {
  return new AppError('validation_error', 400, message);
}

function isbnExistsError(): AppError {
  return new AppError('isbn_exists', 409, 'Ya existe un libro con ese ISBN');
}

function invalidIsbnError(): AppError {
  return new AppError('invalid_isbn', 400, 'El ISBN no es válido');
}

function providersUnavailableError(): AppError {
  return new AppError(
    'providers_unavailable',
    503,
    'Los proveedores de ISBN no están disponibles; inténtalo de nuevo',
  );
}

function cleanAuthors(authors: string[]): string[] {
  return authors
    .map((author) => sanitizePlainText(author))
    .filter((author) => author.length > 0);
}

function cleanOptional(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const cleaned = sanitizePlainText(value);

  return cleaned === '' ? undefined : cleaned;
}

function hasKey(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

/**
 * Convierte el registro interno en el contrato público: fechas ISO y sin
 * `searchText`. La validación conserva el registro solo en los estados que lo
 * tienen.
 */
export function toBook(record: BookRecord): Book {
  const checkedAt = record.validation.checkedAt.toISOString();
  const validation: Book['validation'] =
    record.validation.status === 'verified' || record.validation.status === 'mismatch'
      ? {
          status: record.validation.status,
          checkedAt,
          registryTitle: record.validation.registryTitle,
          registryAuthors: [...record.validation.registryAuthors],
          ...(record.validation.registrySynopsis
            ? { registrySynopsis: record.validation.registrySynopsis }
            : {}),
          differences: record.validation.differences.map((difference) => ({
            ...difference,
          })),
        }
      : { status: record.validation.status, checkedAt };

  return {
    id: record.id,
    title: record.title,
    authors: [...record.authors],
    ...(record.synopsis ? { synopsis: record.synopsis } : {}),
    ...(record.isbn13 ? { isbn13: record.isbn13 } : {}),
    ...(record.publishedYear !== undefined ? { publishedYear: record.publishedYear } : {}),
    ...(record.publisher ? { publisher: record.publisher } : {}),
    ...(record.coverUrl ? { coverUrl: record.coverUrl } : {}),
    validation,
    ...(record.isSelfPublished !== undefined
      ? { isSelfPublished: record.isSelfPublished }
      : {}),
    ...(record.noIsbnReason ? { noIsbnReason: record.noIsbnReason } : {}),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

interface ResolvedValidation {
  isbn13: string;
  validation: BookValidationRecord;
}

/**
 * Resumen para listados: sin sinopsis ni detalle del registro.
 */
export function toBookSummary(record: BookRecord): BookSummary {
  return {
    id: record.id,
    title: record.title,
    authors: [...record.authors],
    ...(record.isbn13 ? { isbn13: record.isbn13 } : {}),
    ...(record.publishedYear !== undefined ? { publishedYear: record.publishedYear } : {}),
    ...(record.publisher ? { publisher: record.publisher } : {}),
    ...(record.coverUrl ? { coverUrl: record.coverUrl } : {}),
    validation: { status: record.validation.status },
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

interface IsbnPayload {
  isbn: string;
  title: string;
  authors: string[];
  publishedYear?: number;
  publisher?: string;
}

/**
 * Service del catálogo: valida el ISBN en el servidor, aplica la sinopsis y
 * garantiza la unicidad. No toca Mongoose; el repositorio es su única salida.
 */
export function createBooksService({
  repository,
  isbnService,
  now = () => new Date(),
}: BooksServiceOptions): BooksService {
  async function resolveByIsbn(payload: IsbnPayload): Promise<ResolvedValidation> {
    const result = await isbnService.validate({
      isbn: payload.isbn,
      title: payload.title,
      authors: payload.authors,
      ...(payload.publishedYear !== undefined
        ? { publishedYear: payload.publishedYear }
        : {}),
      ...(payload.publisher ? { publisher: payload.publisher } : {}),
    });

    if (result.status === 'invalid_isbn' || result.status === 'no_isbn') {
      throw invalidIsbnError();
    }

    if (result.status === 'providers_unavailable') {
      throw providersUnavailableError();
    }

    const checkedAt = new Date(result.checkedAt);

    if (result.status === 'not_found') {
      return {
        isbn13: result.isbn13,
        validation: { status: 'not_found', checkedAt },
      };
    }

    return {
      isbn13: result.isbn13,
      validation: {
        status: result.status,
        checkedAt,
        registryTitle: result.registryTitle,
        registryAuthors: [...result.registryAuthors],
        ...(result.registrySynopsis
          ? { registrySynopsis: result.registrySynopsis }
          : {}),
        differences: result.differences.map((difference) => ({ ...difference })),
      },
    };
  }

  return {
    async create(request: BookCreateRequest): Promise<Book> {
      const title = sanitizePlainText(request.title);

      if (title === '') {
        throw validationError('El título no puede quedar vacío');
      }

      const authors = cleanAuthors(request.authors);
      const publisher = cleanOptional(request.publisher);
      const synopsis = normalizeSynopsisText(request.synopsis);

      let isbn13: string | undefined;
      let validation: BookValidationRecord;
      let isSelfPublished: boolean | undefined;
      let noIsbnReason: BookCreateRequest['noIsbnReason'];

      if (request.isbn) {
        const normalized = normalizeIsbn(request.isbn);

        if (!normalized) {
          throw invalidIsbnError();
        }

        if (await repository.findByIsbn(normalized.isbn13)) {
          throw isbnExistsError();
        }

        const resolved = await resolveByIsbn({
          isbn: request.isbn ?? normalized.isbn13,
          title,
          authors,
          ...(request.publishedYear !== undefined
            ? { publishedYear: request.publishedYear }
            : {}),
          ...(publisher ? { publisher } : {}),
        });

        isbn13 = resolved.isbn13;
        validation = resolved.validation;
      } else {
        if (!request.noIsbnReason) {
          throw validationError('El motivo es obligatorio cuando no hay ISBN');
        }

        validation = { status: 'no_isbn', checkedAt: now() };
        isSelfPublished = true;
        noIsbnReason = request.noIsbnReason;
      }

      const finalSynopsis =
        synopsis ??
        (validation.status === 'verified' || validation.status === 'mismatch'
          ? validation.registrySynopsis
          : undefined);

      try {
        const record = await repository.create({
          title,
          authors,
          ...(finalSynopsis ? { synopsis: finalSynopsis } : {}),
          ...(isbn13 ? { isbn13 } : {}),
          ...(request.publishedYear !== undefined
            ? { publishedYear: request.publishedYear }
            : {}),
          ...(publisher ? { publisher } : {}),
          ...(request.coverUrl ? { coverUrl: request.coverUrl } : {}),
          searchText: buildBookSearchText({
            title,
            authors,
            ...(isbn13 ? { isbn13 } : {}),
          }),
          validation,
          ...(isSelfPublished !== undefined ? { isSelfPublished } : {}),
          ...(noIsbnReason ? { noIsbnReason } : {}),
        });

        return toBook(record);
      } catch (error) {
        if (error instanceof DuplicateIsbnError) {
          throw isbnExistsError();
        }

        throw error;
      }
    },

    async list(query: BookListQuery): Promise<BookListResponse> {
      const result = await repository.findPage({
        page: query.page,
        limit: query.limit,
        ...(query.q ? { q: query.q } : {}),
        ...(query.status ? { status: query.status } : {}),
        sort: query.sort,
      });

      return {
        data: result.items.map(toBookSummary),
        meta: buildPaginationMeta(result.total, query.page, query.limit),
      };
    },

    async findById(id: string): Promise<Book> {
      const record = await repository.findById(id);

      if (!record) {
        throw new AppError('book_not_found', 404, 'El libro no existe');
      }

      return toBook(record);
    },

    async update(id: string, request: BookUpdateRequest): Promise<Book> {
      const current = await repository.findById(id);

      if (!current) {
        throw new AppError('book_not_found', 404, 'El libro no existe');
      }

      const title =
        request.title !== undefined ? sanitizePlainText(request.title) : current.title;

      if (title === '') {
        throw validationError('El título no puede quedar vacío');
      }

      const authors =
        request.authors !== undefined ? cleanAuthors(request.authors) : [...current.authors];
      const publisher = hasKey(request, 'publisher')
        ? request.publisher === null
          ? undefined
          : cleanOptional(request.publisher)
        : current.publisher;
      const publishedYear = hasKey(request, 'publishedYear')
        ? (request.publishedYear ?? undefined)
        : current.publishedYear;
      const coverUrl = hasKey(request, 'coverUrl')
        ? (request.coverUrl ?? undefined)
        : current.coverUrl;

      const isbnProvided = hasKey(request, 'isbn');
      let nextIsbn = current.isbn13;
      let removedIsbn = false;

      if (isbnProvided) {
        if (request.isbn === null) {
          removedIsbn = current.isbn13 !== undefined;
          nextIsbn = undefined;
        } else if (request.isbn !== undefined) {
          const normalized = normalizeIsbn(request.isbn);

          if (!normalized) {
            throw invalidIsbnError();
          }

          nextIsbn = normalized.isbn13;
        }
      }

      const isbnChanged = nextIsbn !== current.isbn13;
      let validation = current.validation;
      let reason = current.noIsbnReason;
      let synopsis = hasKey(request, 'synopsis')
        ? normalizeSynopsisText(request.synopsis ?? undefined)
        : current.synopsis;

      if (!nextIsbn) {
        if (removedIsbn) {
          if (!request.noIsbnReason) {
            throw validationError('El motivo es obligatorio al quitar el ISBN');
          }

          validation = { status: 'no_isbn', checkedAt: now() };
        }

        if (request.noIsbnReason) {
          reason = request.noIsbnReason;
        }
      } else if (isbnChanged) {
        if (await repository.findByIsbn(nextIsbn, id)) {
          throw isbnExistsError();
        }

        const resolved = await resolveByIsbn({
          isbn: request.isbn ?? nextIsbn,
          title,
          authors,
          ...(publishedYear !== undefined ? { publishedYear } : {}),
          ...(publisher ? { publisher } : {}),
        });

        validation = resolved.validation;
        reason = undefined;

        if (!hasKey(request, 'synopsis')) {
          synopsis =
            validation.status === 'verified' || validation.status === 'mismatch'
              ? validation.registrySynopsis
              : undefined;
        }
      } else if (request.title !== undefined || request.authors !== undefined) {
        validation = recalculateValidation(current.validation, title, authors);
      }

      const set: Partial<BookWriteInput> = {
        title,
        authors,
        searchText: buildBookSearchText({
          title,
          authors,
          ...(nextIsbn ? { isbn13: nextIsbn } : {}),
        }),
      };
      const unset: UnsettableBookField[] = [];

      if (publisher) {
        set.publisher = publisher;
      } else {
        unset.push('publisher');
      }

      if (publishedYear !== undefined) {
        set.publishedYear = publishedYear;
      } else {
        unset.push('publishedYear');
      }

      if (coverUrl) {
        set.coverUrl = coverUrl;
      } else {
        unset.push('coverUrl');
      }

      if (synopsis) {
        set.synopsis = synopsis;
      } else {
        unset.push('synopsis');
      }

      if (nextIsbn) {
        if (isbnChanged) {
          set.isbn13 = nextIsbn;
        }

        unset.push('noIsbnReason', 'isSelfPublished');
      } else {
        unset.push('isbn13');

        if (reason) {
          set.noIsbnReason = reason;
          set.isSelfPublished = true;
        }
      }

      if (validation !== current.validation) {
        set.validation = validation;
      }

      try {
        const updated = await repository.update(id, { set, unset });

        if (!updated) {
          throw new AppError('book_not_found', 404, 'El libro no existe');
        }

        return toBook(updated);
      } catch (error) {
        if (error instanceof DuplicateIsbnError) {
          throw isbnExistsError();
        }

        throw error;
      }
    },

    async delete(id: string): Promise<void> {
      const deleted = await repository.delete(id);

      if (!deleted) {
        throw new AppError('book_not_found', 404, 'El libro no existe');
      }
    },
  };
}
