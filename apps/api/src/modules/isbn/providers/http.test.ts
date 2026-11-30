import { describe, expect, it } from 'vitest';

import { fetchJson, type FetchLike } from './http.js';
import { ProviderError } from './provider.js';

const baseOptions = {
  provider: 'open_library' as const,
  timeoutMs: 3000,
};

describe('fetchJson', () => {
  it('devuelve el JSON y usa redirect error y un timeout', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchImpl: FetchLike = async (url, init) => {
      calls.push({ url, init });

      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const result = await fetchJson('https://example.test/data', { ...baseOptions, fetchImpl });

    expect(result).toEqual({ ok: true });
    expect(calls[0]?.url).toBe('https://example.test/data');
    expect(calls[0]?.init?.redirect).toBe('error');
    expect(calls[0]?.init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('traduce un timeout a ProviderError de tipo timeout', async () => {
    const fetchImpl: FetchLike = async () => {
      const error = new Error('timeout');
      error.name = 'TimeoutError';
      throw error;
    };

    await expect(
      fetchJson('https://example.test/data', { ...baseOptions, fetchImpl }),
    ).rejects.toMatchObject({ provider: 'open_library', reason: 'timeout' });
  });

  it('traduce un fallo de red a ProviderError de tipo network', async () => {
    const fetchImpl: FetchLike = async () => {
      throw new Error('sin red');
    };

    await expect(
      fetchJson('https://example.test/data', { ...baseOptions, fetchImpl }),
    ).rejects.toMatchObject({ provider: 'open_library', reason: 'network' });
  });

  it('traduce 5xx y 429 a ProviderError de tipo http', async () => {
    for (const status of [503, 429]) {
      const fetchImpl: FetchLike = async () => new Response('error', { status });

      await expect(
        fetchJson('https://example.test/data', { ...baseOptions, fetchImpl }),
      ).rejects.toMatchObject({ provider: 'open_library', reason: 'http', status });
    }
  });

  it('traduce JSON ilegible a ProviderError de tipo parse', async () => {
    const fetchImpl: FetchLike = async () => new Response('{', { status: 200 });

    await expect(
      fetchJson('https://example.test/data', { ...baseOptions, fetchImpl }),
    ).rejects.toMatchObject({ provider: 'open_library', reason: 'parse' });
  });

  it('no filtra la URL en el mensaje de error', async () => {
    const fetchImpl: FetchLike = async () => new Response('error', { status: 503 });

    const error = await fetchJson('https://example.test/data?key=secreta', {
      ...baseOptions,
      fetchImpl,
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ProviderError);
    expect((error as Error).message).not.toContain('secreta');
    expect((error as Error).message).not.toContain('https://');
  });
});
