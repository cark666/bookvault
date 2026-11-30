import { ISBN_CACHE_TTL_SECONDS } from '@bookvault/shared';
import mongoose, { type Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  ensureIsbnLookupIndexes,
  isbnLookupSchema,
  type IsbnLookup,
} from './isbn.model.js';
import { createIsbnCacheRepository, type IsbnCache } from './isbn.repository.js';

const isbn13 = '9780306406157';
const now = new Date('2026-11-30T00:00:00Z');

const records = [
  {
    provider: 'open_library' as const,
    isbn13,
    title: 'El nombre de la rosa',
    authors: ['Umberto Eco'],
    publishedYear: 1980,
    publisher: 'Bompiani',
    coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
    synopsis: 'Un monasterio y un crimen.',
  },
];

let memory: MongoMemoryServer;
let connection: mongoose.Connection;
let model: Model<IsbnLookup>;
let cache: IsbnCache;

beforeAll(async () => {
  memory = await MongoMemoryServer.create();
  connection = mongoose.createConnection(memory.getUri());
  await connection.asPromise();
  model = connection.model<IsbnLookup>('IsbnLookupTest', isbnLookupSchema, 'isbnLookups');
  await ensureIsbnLookupIndexes(model);
  cache = createIsbnCacheRepository(model);
}, 120_000);

afterAll(async () => {
  await connection.close();
  await memory.stop();
});

beforeEach(async () => {
  await model.deleteMany({});
});

describe('caché isbnLookups', () => {
  it('guarda y recupera una entrada fresca', async () => {
    await cache.save({
      isbn13,
      source: 'open_library',
      records,
      rawPayload: '{"ok":true}',
      fetchedAt: now,
    });

    const found = await cache.findFresh(isbn13, new Date(now.getTime() + 1000));

    expect(found).toEqual({
      isbn13,
      source: 'open_library',
      records,
      rawPayload: '{"ok":true}',
      fetchedAt: now,
    });
  });

  it('ignora una entrada vencida sin esperar al monitor TTL', async () => {
    await cache.save({
      isbn13,
      source: 'open_library',
      records,
      rawPayload: '{}',
      fetchedAt: now,
    });

    const expired = new Date(now.getTime() + ISBN_CACHE_TTL_SECONDS * 1000 + 1);

    await expect(cache.findFresh(isbn13, expired)).resolves.toBeNull();
  });

  it('devuelve null para un ISBN distinto o sin entrada', async () => {
    await expect(cache.findFresh('9780804429573', now)).resolves.toBeNull();
  });

  it('hace upsert por isbn13 y no duplica documentos', async () => {
    await cache.save({
      isbn13,
      source: 'open_library',
      records,
      rawPayload: '{}',
      fetchedAt: now,
    });
    await cache.save({
      isbn13,
      source: 'google_books',
      records: [
        {
          provider: 'google_books',
          isbn13,
          title: 'El nombre de la rosa',
          authors: ['Umberto Eco'],
        },
      ],
      rawPayload: '{"google":true}',
      fetchedAt: new Date(now.getTime() + 1000),
    });

    expect(await model.countDocuments({ isbn13 })).toBe(1);

    const found = await cache.findFresh(isbn13, new Date(now.getTime() + 2000));

    expect(found?.source).toBe('google_books');
    expect(found?.rawPayload).toBe('{"google":true}');
  });

  it('crea el índice único y el índice TTL de 30 días', async () => {
    const indexes = await model.collection.indexes();

    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { isbn13: 1 }, unique: true }),
        expect.objectContaining({
          key: { fetchedAt: 1 },
          expireAfterSeconds: ISBN_CACHE_TTL_SECONDS,
        }),
      ]),
    );
  });
});
