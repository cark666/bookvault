import { ISBN_CACHE_TTL_SECONDS } from '@bookvault/shared';
import { Schema, model, type Model } from 'mongoose';

import type { ProviderRecord } from './providers/provider.js';

export const ISBN_LOOKUP_SOURCES = ['open_library', 'google_books', 'both'] as const;

export type IsbnLookupSource = (typeof ISBN_LOOKUP_SOURCES)[number];

export interface IsbnLookup {
  isbn13: string;
  source: IsbnLookupSource;
  records: ProviderRecord[];
  rawPayload: string;
  fetchedAt: Date;
}

const providerRecordSchema = new Schema<ProviderRecord>(
  {
    provider: { type: String, enum: ['open_library', 'google_books'], required: true },
    isbn13: { type: String },
    title: { type: String, required: true },
    authors: { type: [String], required: true },
    publishedYear: { type: Number },
    publisher: { type: String },
    coverUrl: { type: String },
    synopsis: { type: String },
  },
  { _id: false },
);

export const isbnLookupSchema = new Schema<IsbnLookup>(
  {
    isbn13: { type: String, required: true },
    source: { type: String, enum: ISBN_LOOKUP_SOURCES, required: true },
    records: { type: [providerRecordSchema], required: true },
    rawPayload: { type: String, required: true },
    fetchedAt: { type: Date, required: true },
  },
  { collection: 'isbnLookups', versionKey: false },
);

isbnLookupSchema.index({ isbn13: 1 }, { unique: true });
isbnLookupSchema.index({ fetchedAt: 1 }, { expireAfterSeconds: ISBN_CACHE_TTL_SECONDS });

export const IsbnLookupModel: Model<IsbnLookup> = model<IsbnLookup>(
  'IsbnLookup',
  isbnLookupSchema,
);

/**
 * Crea los índices de forma idempotente. El índice TTL de Mongo borra de forma
 * asíncrona; el service comprueba además la edad de `fetchedAt`.
 */
export async function ensureIsbnLookupIndexes(
  modelToSync: Model<IsbnLookup> = IsbnLookupModel,
): Promise<void> {
  await modelToSync.createIndexes();
}
