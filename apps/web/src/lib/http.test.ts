import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, INVALID_RESPONSE, NETWORK_ERROR, TIMEOUT_ERROR } from './api-error';
import { apiBaseUrl, httpJson } from './http';

type FetchHandler = (url: string, init: RequestInit | undefined) => Promise<Response>;

function stubFetch(handler: FetchHandler) {
  const mock = vi.fn(handler);
  vi.stubGlobal('fetch', mock);
  return mock;
}

function jsonResponse(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('apiBaseUrl', () => {
  it('usa la variable de entorno sin la barra final', () => {
    vi.stubEnv('VITE_API_URL', 'http://api.test/');
    expect(apiBaseUrl()).toBe('http://api.test');
  });

  it('cae a la API local si la variable está vacía', () => {
    vi.stubEnv('VITE_API_URL', '   ');
    expect(apiBaseUrl()).toBe('http://localhost:4000');
  });
});

describe('httpJson', () => {
  it('devuelve el JSON de una respuesta correcta', async () => {
    const fetchMock = stubFetch(async () => jsonResponse(200, { data: [] }));

    await expect(httpJson('/api/books')).resolves.toEqual({ data: [] });

    expect(fetchMock).toHaveBeenCalledWith(
      `${apiBaseUrl()}/api/books`,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('envía cuerpo JSON y cabecera de contenido', async () => {
    const fetchMock = stubFetch(async () => jsonResponse(201, { data: { id: '1' } }));

    await httpJson('/api/books', { method: 'POST', body: { title: 'Dune' } });

    const call = fetchMock.mock.calls[0];
    expect(call?.[1]).toMatchObject({
      method: 'POST',
      body: '{"title":"Dune"}',
      headers: { 'content-type': 'application/json' },
    });
  });

  it('trata el 204 sin cuerpo como null', async () => {
    stubFetch(async () => jsonResponse(204, undefined));

    await expect(httpJson('/api/books/1', { method: 'DELETE' })).resolves.toBeNull();
  });

  it('convierte el sobre de error en ApiError con sus issues', async () => {
    stubFetch(async () =>
      jsonResponse(400, {
        error: {
          code: 'validation_error',
          message: 'Datos inválidos',
          details: { issues: [{ path: 'title', message: 'es obligatorio' }] },
        },
      }),
    );

    const error = await httpJson('/api/books', { method: 'POST', body: {} }).catch(
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'validation_error',
      status: 400,
      issues: [{ path: 'title', message: 'es obligatorio' }],
    });
  });

  it('no intenta leer JSON en errores con cuerpo no JSON', async () => {
    stubFetch(
      async () =>
        ({
          status: 502,
          ok: false,
          text: async () => 'Bad Gateway',
        }) as unknown as Response,
    );

    await expect(httpJson('/api/books')).rejects.toMatchObject({
      code: 'http_error',
      status: 502,
    });
  });

  it('devuelve el cuerpo de un estado aceptado aunque no sea 2xx', async () => {
    stubFetch(async () =>
      jsonResponse(404, {
        status: 'not_found',
        isbn13: '9780306406157',
        candidates: [],
        checkedAt: '2026-12-01T10:00:00.000Z',
      }),
    );

    await expect(
      httpJson('/api/isbn/validate', { method: 'POST', body: {}, acceptStatuses: [404] }),
    ).resolves.toMatchObject({ status: 'not_found' });
  });

  it('rechaza una respuesta correcta que no es JSON', async () => {
    stubFetch(
      async () =>
        ({
          status: 200,
          ok: true,
          text: async () => '<html>',
        }) as unknown as Response,
    );

    await expect(httpJson('/api/books')).rejects.toMatchObject({ code: INVALID_RESPONSE });
  });

  it('traduce un fallo de red', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(httpJson('/api/books')).rejects.toMatchObject({ code: NETWORK_ERROR, status: 0 });
  });

  it('aborta y avisa cuando se supera el tiempo máximo', async () => {
    vi.useFakeTimers();
    stubFetch(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );

    const assertion = expect(httpJson('/api/books', { timeoutMs: 20 })).rejects.toMatchObject({
      code: TIMEOUT_ERROR,
    });

    await vi.advanceTimersByTimeAsync(20);
    await assertion;
  });

  it('respeta la señal externa de cancelación', async () => {
    const controller = new AbortController();
    stubFetch(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );

    const promise = httpJson('/api/books', { signal: controller.signal });
    const assertion = expect(promise).rejects.toMatchObject({ code: NETWORK_ERROR });
    controller.abort();

    await assertion;
  });
});
