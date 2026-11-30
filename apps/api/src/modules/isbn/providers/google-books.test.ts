import { rankCandidates } from '@bookvault/shared';
import { describe, expect, it } from 'vitest';

import type { FetchLike } from './http.js';
import { createGoogleBooksProvider } from './google-books.js';
import { ProviderError } from './provider.js';

const isbn13 = '9780306406157';

const fixture = {
  totalItems: 2,
  items: [
    {
      volumeInfo: {
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedDate: '1980-01-01',
        publisher: 'Bompiani',
        imageLinks: { thumbnail: 'https://books.google.com/cover-1.jpg' },
        industryIdentifiers: [
          { type: 'ISBN_10', identifier: '0306406152' },
          { type: 'ISBN_13', identifier: isbn13 },
        ],
      },
    },
    {
      volumeInfo: {
        title: 'El nombre de la rosa (edición especial)',
        authors: ['Umberto Eco'],
        publishedDate: '2010',
        publisher: 'Otra editorial',
        imageLinks: { thumbnail: 'http://books.google.com/cover-2.jpg' },
        industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780306406114' }],
      },
    },
  ],
};

function providerWith(fetchImpl: FetchLike, apiKey?: string) {
  return createGoogleBooksProvider({
    timeoutMs: 3000,
    ...(apiKey ? { apiKey } : {}),
    fetchImpl,
  });
}

describe('proveedor Google Books', () => {
  it('consulta la URL fija con maxResults acotado y sin clave si no está configurada', async () => {
    let requestedUrl = '';
    const fetchImpl: FetchLike = async (url) => {
      requestedUrl = url;

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    await providerWith(fetchImpl).lookup(isbn13);

    expect(requestedUrl).toBe(
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}&maxResults=10`,
    );
  });

  it('añade la clave de API cuando está configurada', async () => {
    let requestedUrl = '';
    const fetchImpl: FetchLike = async (url) => {
      requestedUrl = url;

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    await providerWith(fetchImpl, 'clave-de-prueba').lookup(isbn13);

    expect(requestedUrl).toContain('key=clave-de-prueba');
  });

  it('mapea varias ediciones sin seleccionar la primera', async () => {
    const fetchImpl: FetchLike = async () => new Response(JSON.stringify(fixture), { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.provider).toBe('google_books');
    expect(result.records).toHaveLength(2);
    expect(result.records.map((record) => record.title)).toEqual([
      'El nombre de la rosa',
      'El nombre de la rosa (edición especial)',
    ]);
    expect(result.records[0]).toMatchObject({
      provider: 'google_books',
      isbn13,
      authors: ['Umberto Eco'],
      publishedYear: 1980,
      publisher: 'Bompiani',
      coverUrl: 'https://books.google.com/cover-1.jpg',
    });
    expect(result.records[1]?.coverUrl).toBeUndefined();
    expect(result.raw).toEqual(fixture);
  });

  it('produce candidatos puntuados sin autoseleccionar la primera edición', async () => {
    const fetchImpl: FetchLike = async () => new Response(JSON.stringify(fixture), { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);
    const candidates = rankCandidates(
      {
        isbn13,
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
      },
      result.records,
    );

    expect(candidates).toHaveLength(2);
    expect(candidates[0]?.isbn13).toBe(isbn13);
    expect(candidates[0]?.score).toBeGreaterThan(candidates[1]?.score ?? 0);
  });

  it('mapea la descripción del volumen como sinopsis limpia', async () => {
    const payload = {
      items: [
        {
          volumeInfo: {
            title: 'El nombre de la rosa',
            authors: ['Umberto Eco'],
            description: '<p>Un monasterio &amp; un crimen.</p>',
          },
        },
      ],
    };
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(payload), { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.records[0]?.synopsis).toBe('Un monasterio & un crimen.');
  });

  it('omite una descripción que queda vacía al limpiarla', async () => {
    const payload = {
      items: [{ volumeInfo: { title: 'Libro', description: '<b></b>' } }],
    };
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(payload), { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.records[0]?.synopsis).toBeUndefined();
  });

  it('devuelve una lista vacía si no hay resultados', async () => {
    const fetchImpl: FetchLike = async () => new Response('{}', { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.records).toEqual([]);
  });

  it('descarta items sin título', async () => {
    const payload = { totalItems: 1, items: [{ volumeInfo: { authors: ['Umberto Eco'] } }] };
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(payload), { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.records).toEqual([]);
  });

  it('traduce timeout, 5xx, 429 y JSON ilegible a ProviderError', async () => {
    const timeout: FetchLike = async () => {
      const error = new Error('timeout');
      error.name = 'TimeoutError';
      throw error;
    };
    const httpError: FetchLike = async () => new Response('error', { status: 503 });
    const rateLimited: FetchLike = async () => new Response('error', { status: 429 });
    const malformed: FetchLike = async () => new Response('{', { status: 200 });

    await expect(providerWith(timeout).lookup(isbn13)).rejects.toMatchObject({
      provider: 'google_books',
      reason: 'timeout',
    });
    await expect(providerWith(httpError).lookup(isbn13)).rejects.toMatchObject({ reason: 'http' });
    await expect(providerWith(rateLimited).lookup(isbn13)).rejects.toMatchObject({ reason: 'http' });
    await expect(providerWith(malformed).lookup(isbn13)).rejects.toMatchObject({ reason: 'parse' });
  });

  it('traduce una respuesta con forma inesperada a ProviderError de parse', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify({ items: [{ volumeInfo: { title: 123 } }] }), { status: 200 });

    await expect(providerWith(fetchImpl).lookup(isbn13)).rejects.toBeInstanceOf(ProviderError);
    await expect(providerWith(fetchImpl).lookup(isbn13)).rejects.toMatchObject({
      provider: 'google_books',
      reason: 'parse',
    });
  });
});
