import { describe, expect, it } from 'vitest';

import type { FetchLike } from './http.js';
import { createOpenLibraryProvider } from './open-library.js';
import { ProviderError } from './provider.js';

const isbn13 = '9780306406157';

const fixture = {
  [`ISBN:${isbn13}`]: {
    title: 'El nombre de la rosa',
    authors: [{ name: 'Umberto Eco' }],
    publish_date: '1980',
    publishers: [{ name: 'Bompiani' }],
    cover: { large: 'https://covers.openlibrary.org/b/id/1-L.jpg' },
    identifiers: { isbn_13: [isbn13] },
  },
};

function providerWith(fetchImpl: FetchLike) {
  return createOpenLibraryProvider({
    timeoutMs: 3000,
    userAgent: 'BookVault/0.1 (test)',
    fetchImpl,
  });
}

describe('proveedor Open Library', () => {
  it('consulta la URL fija con el User-Agent configurado', async () => {
    const requestedUrls: string[] = [];
    let requestedInit: RequestInit | undefined;
    const fetchImpl: FetchLike = async (url, init) => {
      requestedUrls.push(url);
      requestedInit = init;

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    await providerWith(fetchImpl).lookup(isbn13);

    expect(requestedUrls[0]).toBe(
      `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn13}&format=json&jscmd=data`,
    );
    expect(requestedInit?.headers).toMatchObject({
      'User-Agent': 'BookVault/0.1 (test)',
    });
  });

  it('mapea un registro completo a ProviderRecord', async () => {
    const fetchImpl: FetchLike = async () => new Response(JSON.stringify(fixture), { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.provider).toBe('open_library');
    expect(result.records).toEqual([
      {
        provider: 'open_library',
        isbn13,
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
        publisher: 'Bompiani',
        coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
      },
    ]);
    expect(result.raw).toEqual(fixture);
  });

  it('devuelve una lista vacía si no hay resultados', async () => {
    const fetchImpl: FetchLike = async () => new Response('{}', { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.records).toEqual([]);
  });

  it('añade la descripción de la edición al registro exacto', async () => {
    const editionUrl = `https://openlibrary.org/isbn/${isbn13}.json`;
    const requestedUrls: string[] = [];
    const fetchImpl: FetchLike = async (url) => {
      requestedUrls.push(url);

      if (url === editionUrl) {
        return new Response(
          JSON.stringify({ description: '<p>Un monasterio &amp; un crimen.</p>' }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(requestedUrls).toEqual([
      `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn13}&format=json&jscmd=data`,
      editionUrl,
    ]);
    expect(result.records[0]?.synopsis).toBe('Un monasterio & un crimen.');
  });

  it('acepta la descripción como objeto con value', async () => {
    const fetchImpl: FetchLike = async (url) => {
      if (url.includes('/isbn/')) {
        return new Response(
          JSON.stringify({ description: { type: '/type/text', value: 'Una historia.' } }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.records[0]?.synopsis).toBe('Una historia.');
  });

  it('tolera que falle la petición de la descripción', async () => {
    const fetchImpl: FetchLike = async (url) => {
      if (url.includes('/isbn/')) {
        return new Response('error', { status: 503 });
      }

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.records[0]?.title).toBe('El nombre de la rosa');
    expect(result.records[0]?.synopsis).toBeUndefined();
  });

  it('no pide la descripción si no hay registro exacto', async () => {
    const otherEdition = {
      [`ISBN:9780306406114`]: {
        title: 'Otra edición',
        authors: [{ name: 'Umberto Eco' }],
        identifiers: { isbn_13: ['9780306406114'] },
      },
    };
    let calls = 0;
    const fetchImpl: FetchLike = async () => {
      calls += 1;

      return new Response(JSON.stringify(otherEdition), { status: 200 });
    };

    await providerWith(fetchImpl).lookup(isbn13);

    expect(calls).toBe(1);
  });

  it('descarta una portada http', async () => {
    const payload = {
      [`ISBN:${isbn13}`]: {
        ...fixture[`ISBN:${isbn13}`],
        cover: { large: 'http://covers.openlibrary.org/b/id/1-L.jpg' },
      },
    };
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(payload), { status: 200 });

    const result = await providerWith(fetchImpl).lookup(isbn13);

    expect(result.records[0]?.coverUrl).toBeUndefined();
  });

  it('descarta un registro sin título', async () => {
    const payload = { [`ISBN:${isbn13}`]: { authors: [{ name: 'Umberto Eco' }] } };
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

    await expect(providerWith(timeout).lookup(isbn13)).rejects.toBeInstanceOf(ProviderError);
    await expect(providerWith(timeout).lookup(isbn13)).rejects.toMatchObject({ reason: 'timeout' });
    await expect(providerWith(httpError).lookup(isbn13)).rejects.toMatchObject({ reason: 'http' });
    await expect(providerWith(rateLimited).lookup(isbn13)).rejects.toMatchObject({ reason: 'http' });
    await expect(providerWith(malformed).lookup(isbn13)).rejects.toMatchObject({ reason: 'parse' });
  });

  it('traduce una respuesta con forma inesperada a ProviderError de parse', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify({ [`ISBN:${isbn13}`]: { title: 123 } }), { status: 200 });

    await expect(providerWith(fetchImpl).lookup(isbn13)).rejects.toMatchObject({
      provider: 'open_library',
      reason: 'parse',
    });
  });
});
