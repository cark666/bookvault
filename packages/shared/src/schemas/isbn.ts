import { z } from 'zod';

import { BOOK_MAX_SYNOPSIS_LENGTH } from '../constants/books.js';
import {
  ISBN_MAX_AUTHOR_LENGTH,
  ISBN_MAX_AUTHORS,
  ISBN_MAX_CANDIDATES,
  ISBN_MAX_INPUT_LENGTH,
  ISBN_MAX_TITLE_LENGTH,
  ISBN_VALIDATION_STATUSES,
  NO_ISBN_REASONS,
} from '../constants/isbn.js';

export const isbn13Schema = z
  .string()
  .regex(/^\d{13}$/, 'debe ser un ISBN-13 de 13 dígitos');

export const httpsUrlSchema = z
  .string()
  .url('debe ser una URL válida')
  .startsWith('https://', 'debe usar https');

export const authorSchema = z.string().trim().min(1).max(ISBN_MAX_AUTHOR_LENGTH);

export const isbnValidationStatusSchema = z.enum(ISBN_VALIDATION_STATUSES);

export const noIsbnReasonSchema = z.enum(NO_ISBN_REASONS);

export const isbnDifferenceSchema = z
  .object({
    field: z.enum(['title', 'authors', 'year', 'publisher']),
    submitted: z.string(),
    registry: z.string(),
  })
  .strict();

export const isbnCandidateSchema = z
  .object({
    provider: z.enum(['open_library', 'google_books']),
    isbn13: isbn13Schema.optional(),
    title: z.string().trim().min(1).max(ISBN_MAX_TITLE_LENGTH),
    authors: z.array(authorSchema).max(ISBN_MAX_AUTHORS),
    publishedYear: z.number().int().min(1).max(3000).optional(),
    publisher: z.string().trim().min(1).max(200).optional(),
    coverUrl: httpsUrlSchema.optional(),
    score: z.number().min(0).max(1),
  })
  .strict();

export const isbnValidateRequestSchema = z
  .object({
    isbn: z
      .string()
      .trim()
      .max(ISBN_MAX_INPUT_LENGTH)
      .optional()
      .transform((value) => (value === '' ? undefined : value)),
    title: z.string().trim().min(1).max(ISBN_MAX_TITLE_LENGTH),
    authors: z.array(authorSchema).max(ISBN_MAX_AUTHORS).default([]),
    publishedYear: z.number().int().min(1).max(3000).optional(),
    publisher: z.string().trim().min(1).max(200).optional(),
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

function matchResponseSchema(status: 'verified' | 'mismatch') {
  return z
    .object({
      status: z.literal(status),
      isbn13: isbn13Schema,
      registryTitle: z.string().trim().min(1).max(ISBN_MAX_TITLE_LENGTH),
      registryAuthors: z.array(authorSchema).max(ISBN_MAX_AUTHORS),
      registrySynopsis: z.string().trim().min(1).max(BOOK_MAX_SYNOPSIS_LENGTH).optional(),
      differences: z.array(isbnDifferenceSchema),
      candidates: z.array(isbnCandidateSchema).max(ISBN_MAX_CANDIDATES),
      checkedAt: z.string().datetime(),
    })
    .strict();
}

const notFoundResponseSchema = z
  .object({
    status: z.literal('not_found'),
    isbn13: isbn13Schema,
    candidates: z.array(isbnCandidateSchema).max(ISBN_MAX_CANDIDATES),
    checkedAt: z.string().datetime(),
  })
  .strict();

const noIsbnResponseSchema = z
  .object({
    status: z.literal('no_isbn'),
    isSelfPublished: z.literal(true),
    noIsbnReason: noIsbnReasonSchema,
  })
  .strict();

export const isbnValidateResponseSchema = z.union([
  matchResponseSchema('verified'),
  matchResponseSchema('mismatch'),
  notFoundResponseSchema,
  noIsbnResponseSchema,
]);

export type IsbnValidationStatus = z.infer<typeof isbnValidationStatusSchema>;

export type NoIsbnReason = z.infer<typeof noIsbnReasonSchema>;

export type IsbnDifference = z.infer<typeof isbnDifferenceSchema>;

export type IsbnCandidate = z.infer<typeof isbnCandidateSchema>;

export type IsbnValidateRequest = z.infer<typeof isbnValidateRequestSchema>;

export type IsbnValidateResponse = z.infer<typeof isbnValidateResponseSchema>;
