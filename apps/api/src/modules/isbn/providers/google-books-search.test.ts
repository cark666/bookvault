import { describe, expect, it } from 'vitest';

import type { FetchLike } from './http.js';
import { createGoogleBooksProvider } from './google-books.js';
import { ProviderError } from './provider.js';

function providerWith(fetchImpl: FetchLike, apiKey?: string) {
  return createGoogleBooksProvider({
    timeoutMs: 3000,
    ...(apiKey ? { apiKey } : {}),
    fetchImpl,
  });
}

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
          { type: 'ISBN_13', identifier: '9780306406157' },
        ],
      },
    },
    {
      volumeInfo: {
        title: 'Sin ISBN',
        authors: [],
      },
    },
  ],
};

describe('búsqueda en Google Books', () => {
  it('consulta la URL fija por título con maxResults, startIndex y printType', async () => {
    let requestedUrl = '';
    const fetchImpl: FetchLike = async (url) => {
      requestedUrl = url;

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'el nombre de la rosa',
      limit: 40,
    });

    expect(requestedUrl).toBe(
      'https://www.googleapis.com/books/v1/volumes?q=intitle%3A%22el%20nombre%20de%20la%20rosa%22&maxResults=40&startIndex=0&printType=books',
    );
  });

  it('consulta por autoría y añade la clave cuando existe', async () => {
    let requestedUrl = '';
    const fetchImpl: FetchLike = async (url) => {
      requestedUrl = url;

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    await providerWith(fetchImpl, 'clave-de-prueba').search({
      mode: 'author',
      term: 'umberto eco',
      limit: 10,
    });

    expect(requestedUrl).toContain('q=inauthor%3A%22umberto%20eco%22');
    expect(requestedUrl).toContain('maxResults=10');
    expect(requestedUrl).toContain('key=clave-de-prueba');
  });

  it('escapa comillas y barras invertidas en la consulta', async () => {
    let requestedUrl = '';
    const fetchImpl: FetchLike = async (url) => {
      requestedUrl = url;

      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    };

    await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'd"Artagnan\\x',
      limit: 10,
    });

    const q = new URL(requestedUrl).searchParams.get('q');

    expect(q).toBe('intitle:"d\\"Artagnan\\\\x"');
  });

  it('mapea los volúmenes, normaliza ISBN-10 e ISBN-13 y descarta los que no tienen título', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(fixture), { status: 200 });

    const result = await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'el nombre de la rosa',
      limit: 40,
    });

    expect(result.provider).toBe('google_books');
    expect(result.total).toBe(2);
    expect(result.records).toEqual([
      {
        provider: 'google_books',
        isbn13: '9780306406157',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
        publisher: 'Bompiani',
        coverUrl: 'https://books.google.com/cover-1.jpg',
      },
      {
        provider: 'google_books',
        title: 'Sin ISBN',
        authors: [],
      },
    ]);
  });

  it('convierte un ISBN-10 sin ISBN-13 y omite los ISBN inválidos', async () => {
    const payload = {
      items: [
        {
          volumeInfo: {
            title: 'Libro',
            industryIdentifiers: [{ type: 'ISBN_10', identifier: '0306406152' }],
          },
        },
        {
          volumeInfo: {
            title: 'Otro',
            industryIdentifiers: [{ type: 'ISBN_13', identifier: '123' }],
          },
        },
      ],
    };
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(payload), { status: 200 });

    const result = await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'libro',
      limit: 40,
    });

    expect(result.records[0]?.isbn13).toBe('9780306406157');
    expect(result.records[1]?.isbn13).toBeUndefined();
  });

  it('descarta una portada http y limpia los textos', async () => {
    const payload = {
      items: [
        {
          volumeInfo: {
            title: '<b>Libro</b> &amp; más',
            authors: ['  Autora  '],
            publisher: '  Editorial  ',
            imageLinks: { thumbnail: 'http://books.google.com/cover.jpg' },
          },
        },
      ],
    };
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(payload), { status: 200 });

    const result = await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'libro',
      limit: 40,
    });

    expect(result.records[0]).toMatchObject({
      title: 'Libro & más',
      authors: ['Autora'],
      publisher: 'Editorial',
    });
    expect(result.records[0]?.coverUrl).toBeUndefined();
  });

  it('usa los registros como total si falta totalItems', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify({ items: [{ volumeInfo: { title: 'Uno' } }] }), {
        status: 200,
      });

    const result = await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'x',
      limit: 10,
    });

    expect(result.total).toBe(1);
  });

  it('devuelve una lista vacía si no hay resultados', async () => {
    const fetchImpl: FetchLike = async () => new Response('{}', { status: 200 });

    const result = await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'x',
      limit: 10,
    });

    expect(result.records).toEqual([]);
    expect(result.total).toBe(0);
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

    await expect(
      providerWith(timeout).search({ mode: 'title', term: 'x', limit: 10 }),
    ).rejects.toMatchObject({ provider: 'google_books', reason: 'timeout' });
    await expect(
      providerWith(httpError).search({ mode: 'title', term: 'x', limit: 10 }),
    ).rejects.toMatchObject({ reason: 'http' });
    await expect(
      providerWith(rateLimited).search({ mode: 'author', term: 'x', limit: 10 }),
    ).rejects.toMatchObject({ reason: 'http' });
    await expect(
      providerWith(malformed).search({ mode: 'title', term: 'x', limit: 10 }),
    ).rejects.toBeInstanceOf(ProviderError);
  });

  it('traduce una respuesta con forma inesperada a ProviderError de parse', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify({ items: [{ volumeInfo: { title: 123 } }] }), { status: 200 });

    await expect(
      providerWith(fetchImpl).search({ mode: 'title', term: 'x', limit: 10 }),
    ).rejects.toMatchObject({ provider: 'google_books', reason: 'parse' });
  });
});
