import { describe, expect, it } from 'vitest';

import type { FetchLike } from './http.js';
import { createOpenLibraryProvider } from './open-library.js';
import { ProviderError } from './provider.js';

const searchFields = 'title,author_name,first_publish_year,publisher,isbn,cover_i';

function providerWith(fetchImpl: FetchLike) {
  return createOpenLibraryProvider({
    timeoutMs: 3000,
    userAgent: 'BookVault/0.1 (test)',
    fetchImpl,
  });
}

const fixture = {
  num_found: 3,
  docs: [
    {
      title: 'El nombre de la rosa',
      author_name: ['Umberto Eco'],
      first_publish_year: 1980,
      publisher: ['Bompiani'],
      isbn: ['0306406152', '9780306406157'],
      cover_i: 123,
    },
    {
      title: 'Otra edición',
      author_name: ['Umberto Eco'],
      isbn: '9780306406119',
    },
    {
      author_name: ['Sin título'],
    },
  ],
};

describe('búsqueda en Open Library', () => {
  it('consulta la URL fija por título con el User-Agent y los campos acotados', async () => {
    let requestedUrl = '';
    let requestedInit: RequestInit | undefined;
    const fetchImpl: FetchLike = async (url, init) => {
      requestedUrl = url;
      requestedInit = init;

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'el nombre de la rosa',
      limit: 40,
    });

    expect(requestedUrl).toBe(
      `https://openlibrary.org/search.json?title=el%20nombre%20de%20la%20rosa&limit=40&fields=${searchFields}`,
    );
    expect(requestedInit?.headers).toMatchObject({
      'User-Agent': 'BookVault/0.1 (test)',
    });
  });

  it('consulta por autoría', async () => {
    let requestedUrl = '';
    const fetchImpl: FetchLike = async (url) => {
      requestedUrl = url;

      return new Response(JSON.stringify(fixture), { status: 200 });
    };

    await providerWith(fetchImpl).search({ mode: 'author', term: 'umberto eco', limit: 10 });

    expect(requestedUrl).toContain('author=umberto%20eco');
    expect(requestedUrl).toContain('limit=10');
  });

  it('mapea los documentos, normaliza el ISBN y descarta los que no tienen título', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(fixture), { status: 200 });

    const result = await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'el nombre de la rosa',
      limit: 40,
    });

    expect(result.provider).toBe('open_library');
    expect(result.total).toBe(3);
    expect(result.records).toEqual([
      {
        provider: 'open_library',
        isbn13: '9780306406157',
        title: 'El nombre de la rosa',
        authors: ['Umberto Eco'],
        publishedYear: 1980,
        publisher: 'Bompiani',
        coverUrl: 'https://covers.openlibrary.org/b/id/123-M.jpg',
      },
      {
        provider: 'open_library',
        isbn13: '9780306406119',
        title: 'Otra edición',
        authors: ['Umberto Eco'],
      },
    ]);
  });

  it('elige el primer ISBN válido de la lista y omite los inválidos', async () => {
    const payload = {
      docs: [
        {
          title: 'Libro',
          isbn: ['123', '0306406152'],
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
  });

  it('deja el ISBN ausente cuando no hay ninguno válido', async () => {
    const payload = { docs: [{ title: 'Libro', isbn: ['123', '456'] }] };
    const fetchImpl: FetchLike = async () =>
      new Response(JSON.stringify(payload), { status: 200 });

    const result = await providerWith(fetchImpl).search({
      mode: 'title',
      term: 'libro',
      limit: 40,
    });

    expect(result.records[0]?.isbn13).toBeUndefined();
  });

  it('limpia y recorta los textos del proveedor', async () => {
    const payload = {
      docs: [
        {
          title: '<b>Libro</b> &amp; más',
          author_name: ['  Autora  '],
          publisher: ['  Editorial  '],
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
  });

  it('acepta numFound además de num_found y usa los registros si falta el total', async () => {
    const withNumFound: FetchLike = async () =>
      new Response(JSON.stringify({ numFound: 7, docs: [] }), { status: 200 });
    const withoutTotal: FetchLike = async () =>
      new Response(
        JSON.stringify({ docs: [{ title: 'Uno' }, { title: 'Dos' }] }),
        { status: 200 },
      );

    expect(
      (await providerWith(withNumFound).search({ mode: 'title', term: 'x', limit: 10 })).total,
    ).toBe(7);
    expect(
      (await providerWith(withoutTotal).search({ mode: 'title', term: 'x', limit: 10 })).total,
    ).toBe(2);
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
    ).rejects.toMatchObject({ provider: 'open_library', reason: 'timeout' });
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
      new Response(JSON.stringify({ docs: [{ title: 123 }] }), { status: 200 });

    await expect(
      providerWith(fetchImpl).search({ mode: 'title', term: 'x', limit: 10 }),
    ).rejects.toMatchObject({ provider: 'open_library', reason: 'parse' });
  });
});
