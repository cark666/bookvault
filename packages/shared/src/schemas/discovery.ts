import { z } from 'zod';

import { BOOK_MAX_PUBLISHER_LENGTH } from '../constants/books.js';
import {
  DISCOVERY_DEFAULT_MODE,
  DISCOVERY_MAX_QUERY_LENGTH,
  DISCOVERY_PAGE_DEFAULT,
  DISCOVERY_PAGE_MAX,
  DISCOVERY_SEARCH_MODES,
} from '../constants/discovery.js';
import {
  ISBN_MAX_AUTHORS,
  ISBN_MAX_INPUT_LENGTH,
  ISBN_MAX_TITLE_LENGTH,
} from '../constants/isbn.js';
import { authorSchema, httpsUrlSchema, isbn13Schema } from './isbn.js';

export const discoveryProviderSchema = z.enum(['open_library', 'google_books']);

export const discoveryModeSchema = z.enum(DISCOVERY_SEARCH_MODES);

export const discoverySearchQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(DISCOVERY_MAX_QUERY_LENGTH),
    by: discoveryModeSchema.default(DISCOVERY_DEFAULT_MODE),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(DISCOVERY_PAGE_MAX)
      .default(DISCOVERY_PAGE_DEFAULT),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.by === 'isbn' && value.q.length > ISBN_MAX_INPUT_LENGTH) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['q'],
        message: `no puede superar ${ISBN_MAX_INPUT_LENGTH} caracteres en una búsqueda por ISBN`,
      });
    }
  });

export const discoveryResultSchema = z
  .object({
    providers: z
      .array(discoveryProviderSchema)
      .min(1)
      .max(2)
      .refine((providers) => new Set(providers).size === providers.length, {
        message: 'no puede repetir fuentes',
      }),
    title: z.string().trim().min(1).max(ISBN_MAX_TITLE_LENGTH),
    authors: z.array(authorSchema).max(ISBN_MAX_AUTHORS),
    isbn13: isbn13Schema.optional(),
    publishedYear: z.number().int().min(1).max(3000).optional(),
    publisher: z.string().trim().min(1).max(BOOK_MAX_PUBLISHER_LENGTH).optional(),
    coverUrl: httpsUrlSchema.optional(),
    alreadyInLibrary: z.boolean(),
  })
  .strict();

export const discoveryMetaSchema = z
  .object({
    page: z.number().int().min(1),
    limit: z.number().int().min(1).max(DISCOVERY_PAGE_MAX),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
    truncated: z.boolean(),
    degraded: z.boolean(),
  })
  .strict();

export const discoverySearchResponseSchema = z
  .object({
    data: z.array(discoveryResultSchema).max(DISCOVERY_PAGE_MAX),
    meta: discoveryMetaSchema,
  })
  .strict();

export type DiscoveryProvider = z.infer<typeof discoveryProviderSchema>;

export type DiscoverySearchQuery = z.infer<typeof discoverySearchQuerySchema>;

export type DiscoveryResult = z.infer<typeof discoveryResultSchema>;

export type DiscoveryMeta = z.infer<typeof discoveryMetaSchema>;

export type DiscoverySearchResponse = z.infer<typeof discoverySearchResponseSchema>;
