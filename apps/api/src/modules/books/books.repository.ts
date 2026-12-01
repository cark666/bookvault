import {
  escapeRegex,
  normalizeSearchText,
  type BookSort,
  type IsbnDifference,
  type NoIsbnReason,
  type SavedValidationStatus,
} from '@bookvault/shared';
import { Types, type FilterQuery, type Model, type UpdateQuery } from 'mongoose';

import {
  BookModel,
  type Book,
} from './books.model.js';

export type BookValidationRecord =
  | {
      status: 'verified' | 'mismatch';
      checkedAt: Date;
      registryTitle: string;
      registryAuthors: string[];
      registrySynopsis?: string;
      differences: IsbnDifference[];
    }
  | { status: 'not_found' | 'no_isbn'; checkedAt: Date };

export interface BookRecord {
  id: string;
  title: string;
  authors: string[];
  synopsis?: string;
  isbn13?: string;
  publishedYear?: number;
  publisher?: string;
  coverUrl?: string;
  validation: BookValidationRecord;
  isSelfPublished?: boolean;
  noIsbnReason?: NoIsbnReason;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookWriteInput {
  title: string;
  authors: string[];
  synopsis?: string;
  isbn13?: string;
  publishedYear?: number;
  publisher?: string;
  coverUrl?: string;
  searchText: string;
  validation: BookValidationRecord;
  isSelfPublished?: boolean;
  noIsbnReason?: NoIsbnReason;
}

export type UnsettableBookField =
  | 'synopsis'
  | 'isbn13'
  | 'publishedYear'
  | 'publisher'
  | 'coverUrl'
  | 'isSelfPublished'
  | 'noIsbnReason';

export interface BookUpdateInput {
  set: Partial<BookWriteInput>;
  unset?: UnsettableBookField[];
}

export interface BookPageQuery {
  page: number;
  limit: number;
  q?: string;
  status?: SavedValidationStatus;
  sort: BookSort;
}

export interface BookPage {
  items: BookRecord[];
  total: number;
}

export interface BookRepository {
  create(input: BookWriteInput): Promise<BookRecord>;
  findById(id: string): Promise<BookRecord | null>;
  findByIsbn(isbn13: string, excludeId?: string): Promise<BookRecord | null>;
  findExistingIsbns(isbns: string[]): Promise<string[]>;
  findPage(query: BookPageQuery): Promise<BookPage>;
  update(id: string, input: BookUpdateInput): Promise<BookRecord | null>;
  delete(id: string): Promise<boolean>;
}

/**
 * Error de dominio para que el service traduzca la clave duplicada de Mongo a
 * `isbn_exists` sin conocer el driver.
 */
export class DuplicateIsbnError extends Error {
  constructor() {
    super('Ya existe un libro con ese ISBN');
    this.name = 'DuplicateIsbnError';
  }
}

const SORTS: Record<BookSort, Record<string, 1 | -1>> = {
  created_desc: { createdAt: -1, _id: -1 },
  created_asc: { createdAt: 1, _id: 1 },
  title_asc: { title: 1, _id: 1 },
  title_desc: { title: -1, _id: -1 },
  year_desc: { publishedYear: -1, createdAt: -1, _id: -1 },
  year_asc: { publishedYear: 1, createdAt: 1, _id: 1 },
};

type StoredBook = Book & { _id: Types.ObjectId };

function isDuplicateKey(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  return (error as { code?: unknown }).code === 11000;
}

function toValidation(document: StoredBook): BookValidationRecord {
  const validation = document.validation;

  if (validation.status === 'verified' || validation.status === 'mismatch') {
    return {
      status: validation.status,
      checkedAt: validation.checkedAt,
      registryTitle: validation.registryTitle ?? document.title,
      registryAuthors: validation.registryAuthors
        ? [...validation.registryAuthors]
        : [...document.authors],
      ...(validation.registrySynopsis
        ? { registrySynopsis: validation.registrySynopsis }
        : {}),
      differences: validation.differences
        ? validation.differences.map((difference) => ({ ...difference }))
        : [],
    };
  }

  return { status: validation.status, checkedAt: validation.checkedAt };
}

function toRecord(document: StoredBook): BookRecord {
  return {
    id: document._id.toString(),
    title: document.title,
    authors: [...document.authors],
    ...(document.synopsis ? { synopsis: document.synopsis } : {}),
    ...(document.isbn13 ? { isbn13: document.isbn13 } : {}),
    ...(document.publishedYear !== undefined ? { publishedYear: document.publishedYear } : {}),
    ...(document.publisher ? { publisher: document.publisher } : {}),
    ...(document.coverUrl ? { coverUrl: document.coverUrl } : {}),
    validation: toValidation(document),
    ...(document.isSelfPublished !== undefined
      ? { isSelfPublished: document.isSelfPublished }
      : {}),
    ...(document.noIsbnReason ? { noIsbnReason: document.noIsbnReason } : {}),
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

function buildFilter(query: BookPageQuery): FilterQuery<Book> {
  const filter: FilterQuery<Book> = {};
  const term = query.q ? normalizeSearchText(query.q) : '';

  if (term) {
    const terms = term.split(' ').filter((value) => value !== '');

    if (terms.length === 1) {
      filter.searchText = { $regex: escapeRegex(terms[0] ?? '') };
    } else {
      filter.$and = terms.map((value) => ({
        searchText: { $regex: escapeRegex(value) },
      }));
    }
  }

  if (query.status) {
    filter['validation.status'] = query.status;
  }

  return filter;
}

/**
 * Repository de `books`. Es el único punto que toca el modelo; el service
 * decide el estado, la sinopsis y la unicidad.
 */
export function createBookRepository(model: Model<Book> = BookModel): BookRepository {
  return {
    async create(input: BookWriteInput): Promise<BookRecord> {
      try {
        const created = await model.create(input);

        // `toObject()` evita que los subdocumentos de la validación viajen con
        // los campos internos de Mongoose (`$__`, `__parentArray`, …).
        return toRecord(created.toObject());
      } catch (error) {
        throw isDuplicateKey(error) ? new DuplicateIsbnError() : error;
      }
    },

    async findById(id: string): Promise<BookRecord | null> {
      const document = await model.findById(id).lean().exec();

      return document ? toRecord(document) : null;
    },

    async findByIsbn(isbn13: string, excludeId?: string): Promise<BookRecord | null> {
      const filter: FilterQuery<Book> = { isbn13 };

      if (excludeId) {
        filter._id = { $ne: new Types.ObjectId(excludeId) };
      }

      const document = await model.findOne(filter).lean().exec();

      return document ? toRecord(document) : null;
    },

    async findExistingIsbns(isbns: string[]): Promise<string[]> {
      if (isbns.length === 0) {
        return [];
      }

      const documents = await model
        .find({ isbn13: { $in: isbns } })
        .select({ isbn13: 1 })
        .lean()
        .exec();

      return documents
        .map((document) => document.isbn13)
        .filter((isbn13): isbn13 is string => typeof isbn13 === 'string');
    },

    async findPage(query: BookPageQuery): Promise<BookPage> {
      const filter = buildFilter(query);
      const find = model
        .find(filter)
        .sort(SORTS[query.sort])
        .skip((query.page - 1) * query.limit)
        .limit(query.limit);

      if (query.sort === 'title_asc' || query.sort === 'title_desc') {
        find.collation({ locale: 'es', strength: 2 });
      }

      const [documents, total] = await Promise.all([
        find.lean().exec(),
        model.countDocuments(filter).exec(),
      ]);

      return { items: documents.map((document) => toRecord(document)), total };
    },

    async update(id: string, input: BookUpdateInput): Promise<BookRecord | null> {
      const update: UpdateQuery<Book> = { $set: input.set };

      if (input.unset && input.unset.length > 0) {
        update.$unset = Object.fromEntries(input.unset.map((field) => [field, 1]));
      }

      try {
        const document = await model
          .findByIdAndUpdate(id, update, { new: true, runValidators: true })
          .lean()
          .exec();

        return document ? toRecord(document) : null;
      } catch (error) {
        throw isDuplicateKey(error) ? new DuplicateIsbnError() : error;
      }
    },

    async delete(id: string): Promise<boolean> {
      const result = await model.deleteOne({ _id: id }).exec();

      return result.deletedCount === 1;
    },
  };
}
