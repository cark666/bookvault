import { z } from 'zod';

import {
  BOOK_DEFAULT_SORT,
  BOOK_ID_PATTERN,
  BOOK_MAX_AUTHORS,
  BOOK_MAX_PUBLISHER_LENGTH,
  BOOK_MAX_SEARCH_LENGTH,
  BOOK_MAX_SYNOPSIS_INPUT_LENGTH,
  BOOK_MAX_SYNOPSIS_LENGTH,
  BOOK_MAX_TITLE_LENGTH,
  BOOK_PAGE_DEFAULT,
  BOOK_PAGE_MAX,
  BOOK_SORT_VALUES,
  SAVED_VALIDATION_STATUSES,
} from '../constants/books.js';
import { ISBN_MAX_INPUT_LENGTH } from '../constants/isbn.js';
import {
  authorSchema,
  isbn13Schema,
  isbnDifferenceSchema,
  httpsUrlSchema,
  noIsbnReasonSchema,
} from './isbn.js';

const yearSchema = z.number().int().min(1).max(3000);

const synopsisSchema = z.string().trim().min(1).max(BOOK_MAX_SYNOPSIS_LENGTH);

const publisherSchema = z.string().trim().min(1).max(BOOK_MAX_PUBLISHER_LENGTH);

const isbnInputSchema = z
  .string()
  .trim()
  .max(ISBN_MAX_INPUT_LENGTH)
  .transform((value) => (value === '' ? undefined : value));

const synopsisInputSchema = z
  .string()
  .trim()
  .max(BOOK_MAX_SYNOPSIS_INPUT_LENGTH)
  .transform((value) => (value === '' ? undefined : value));

function matchValidationSchema(status: 'verified' | 'mismatch') {
  return z
    .object({
      status: z.literal(status),
      checkedAt: z.string().datetime(),
      registryTitle: z.string().trim().min(1).max(BOOK_MAX_TITLE_LENGTH),
      registryAuthors: z.array(authorSchema).max(BOOK_MAX_AUTHORS),
      registrySynopsis: synopsisSchema.optional(),
      differences: z.array(isbnDifferenceSchema),
    })
    .strict();
}

function lookupValidationSchema(status: 'not_found' | 'no_isbn') {
  return z
    .object({
      status: z.literal(status),
      checkedAt: z.string().datetime(),
    })
    .strict();
}

export const savedValidationStatusSchema = z.enum(SAVED_VALIDATION_STATUSES);

export const bookValidationSchema = z.union([
  matchValidationSchema('verified'),
  matchValidationSchema('mismatch'),
  lookupValidationSchema('not_found'),
  lookupValidationSchema('no_isbn'),
]);

export const bookSchema = z
  .object({
    id: z.string().regex(BOOK_ID_PATTERN, 'debe ser un identificador válido'),
    title: z.string().trim().min(1).max(BOOK_MAX_TITLE_LENGTH),
    authors: z.array(authorSchema).max(BOOK_MAX_AUTHORS),
    synopsis: synopsisSchema.optional(),
    isbn13: isbn13Schema.optional(),
    publishedYear: yearSchema.optional(),
    publisher: publisherSchema.optional(),
    coverUrl: httpsUrlSchema.optional(),
    validation: bookValidationSchema,
    isSelfPublished: z.boolean().optional(),
    noIsbnReason: noIsbnReasonSchema.optional(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const bookSummarySchema = z
  .object({
    id: z.string().regex(BOOK_ID_PATTERN, 'debe ser un identificador válido'),
    title: z.string().trim().min(1).max(BOOK_MAX_TITLE_LENGTH),
    authors: z.array(authorSchema).max(BOOK_MAX_AUTHORS),
    isbn13: isbn13Schema.optional(),
    publishedYear: yearSchema.optional(),
    publisher: publisherSchema.optional(),
    coverUrl: httpsUrlSchema.optional(),
    validation: z
      .object({ status: savedValidationStatusSchema })
      .strict(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const paginationMetaSchema = z
  .object({
    page: z.number().int().min(1),
    limit: z.number().int().min(1).max(BOOK_PAGE_MAX),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  })
  .strict();

export const bookResponseEnvelopeSchema = z
  .object({ data: bookSchema })
  .strict();

export const bookListResponseSchema = z
  .object({
    data: z.array(bookSummarySchema).max(BOOK_PAGE_MAX),
    meta: paginationMetaSchema,
  })
  .strict();

export const bookCreateRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(BOOK_MAX_TITLE_LENGTH),
    authors: z.array(authorSchema).max(BOOK_MAX_AUTHORS).default([]),
    synopsis: synopsisInputSchema.optional(),
    isbn: isbnInputSchema.optional(),
    publishedYear: yearSchema.optional(),
    publisher: z
      .string()
      .trim()
      .max(BOOK_MAX_PUBLISHER_LENGTH)
      .optional()
      .transform((value) => (value === '' ? undefined : value)),
    coverUrl: httpsUrlSchema.optional(),
    noIsbnReason: noIsbnReasonSchema.optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (!value.isbn && !value.noIsbnReason) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['noIsbnReason'],
        message: 'es obligatorio cuando no hay ISBN',
      });
    }

    if (value.isbn && value.noIsbnReason) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['noIsbnReason'],
        message: 'solo se indica cuando no hay ISBN',
      });
    }
  });

export const bookUpdateRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(BOOK_MAX_TITLE_LENGTH).optional(),
    authors: z.array(authorSchema).max(BOOK_MAX_AUTHORS).optional(),
    synopsis: z
      .string()
      .trim()
      .max(BOOK_MAX_SYNOPSIS_INPUT_LENGTH)
      .nullable()
      .transform((value) => (value === '' ? null : value))
      .optional(),
    isbn: z
      .string()
      .trim()
      .max(ISBN_MAX_INPUT_LENGTH)
      .nullable()
      .transform((value) => (value === '' ? null : value))
      .optional(),
    publishedYear: yearSchema.nullable().optional(),
    publisher: z
      .string()
      .trim()
      .max(BOOK_MAX_PUBLISHER_LENGTH)
      .nullable()
      .transform((value) => (value === '' ? null : value))
      .optional(),
    coverUrl: z
      .union([httpsUrlSchema, z.literal('')])
      .nullable()
      .transform((value) => (value === '' ? null : value))
      .optional(),
    noIsbnReason: noIsbnReasonSchema.nullable().optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (Object.keys(value).length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'no hay campos que actualizar',
      });
    }

    const isbnProvided = Object.prototype.hasOwnProperty.call(value, 'isbn');

    if (value.isbn === null && !value.noIsbnReason) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['noIsbnReason'],
        message: 'es obligatorio al quitar el ISBN',
      });
    }

    if (typeof value.isbn === 'string' && value.noIsbnReason != null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['noIsbnReason'],
        message: 'solo se indica cuando no hay ISBN',
      });
    }

    if (!isbnProvided && value.noIsbnReason != null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['noIsbnReason'],
        message: 'solo se indica al quitar el ISBN',
      });
    }
  });

export const bookListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(BOOK_PAGE_MAX)
      .default(BOOK_PAGE_DEFAULT),
    q: z
      .string()
      .trim()
      .max(BOOK_MAX_SEARCH_LENGTH)
      .optional()
      .transform((value) => (value === '' ? undefined : value)),
    status: savedValidationStatusSchema.optional(),
    sort: z.enum(BOOK_SORT_VALUES).default(BOOK_DEFAULT_SORT),
  })
  .strict();

export const bookIdParamSchema = z
  .object({
    id: z.string().regex(BOOK_ID_PATTERN, 'debe ser un identificador válido'),
  })
  .strict();

export type BookValidation = z.infer<typeof bookValidationSchema>;

export type Book = z.infer<typeof bookSchema>;

export type BookSummary = z.infer<typeof bookSummarySchema>;

export type BookCreateRequest = z.infer<typeof bookCreateRequestSchema>;

export type BookUpdateRequest = z.infer<typeof bookUpdateRequestSchema>;

export type BookListQuery = z.infer<typeof bookListQuerySchema>;

export type BookIdParam = z.infer<typeof bookIdParamSchema>;

export type BookListResponse = z.infer<typeof bookListResponseSchema>;

export type SavedValidationStatus = z.infer<typeof savedValidationStatusSchema>;
