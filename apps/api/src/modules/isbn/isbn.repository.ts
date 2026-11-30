import { ISBN_CACHE_TTL_SECONDS } from '@bookvault/shared';
import type { Model } from 'mongoose';

import {
  IsbnLookupModel,
  type IsbnLookup,
  type IsbnLookupSource,
} from './isbn.model.js';
import type { ProviderRecord } from './providers/provider.js';

export interface CachedIsbnLookup {
  isbn13: string;
  source: IsbnLookupSource;
  records: ProviderRecord[];
  rawPayload: string;
  fetchedAt: Date;
}

export interface SaveIsbnLookupInput {
  isbn13: string;
  source: IsbnLookupSource;
  records: ProviderRecord[];
  rawPayload: string;
  fetchedAt: Date;
}

export interface IsbnCache {
  findFresh(isbn13: string, now: Date): Promise<CachedIsbnLookup | null>;
  save(input: SaveIsbnLookupInput): Promise<void>;
}

/**
 * Repository de `isbnLookups`. Es el único punto que toca el modelo; el
 * service decide si una entrada está vigente y qué hacer con los registros.
 */
export function createIsbnCacheRepository(
  model: Model<IsbnLookup> = IsbnLookupModel,
): IsbnCache {
  return {
    async findFresh(isbn13: string, now: Date): Promise<CachedIsbnLookup | null> {
      const document = await model.findOne({ isbn13 }).lean().exec();

      if (!document) {
        return null;
      }

      const ageMs = now.getTime() - document.fetchedAt.getTime();

      if (
        !Number.isFinite(ageMs) ||
        ageMs < 0 ||
        ageMs >= ISBN_CACHE_TTL_SECONDS * 1000
      ) {
        return null;
      }

      return {
        isbn13: document.isbn13,
        source: document.source,
        records: document.records.map((record) => ({
          provider: record.provider,
          ...(record.isbn13 ? { isbn13: record.isbn13 } : {}),
          title: record.title,
          authors: [...record.authors],
          ...(record.publishedYear !== undefined
            ? { publishedYear: record.publishedYear }
            : {}),
          ...(record.publisher ? { publisher: record.publisher } : {}),
          ...(record.coverUrl ? { coverUrl: record.coverUrl } : {}),
          ...(record.synopsis ? { synopsis: record.synopsis } : {}),
        })),
        rawPayload: document.rawPayload,
        fetchedAt: document.fetchedAt,
      };
    },

    async save(input: SaveIsbnLookupInput): Promise<void> {
      await model
        .updateOne(
          { isbn13: input.isbn13 },
          {
            $set: {
              source: input.source,
              records: input.records,
              rawPayload: input.rawPayload,
              fetchedAt: input.fetchedAt,
            },
          },
          { upsert: true },
        )
        .exec();
    },
  };
}
