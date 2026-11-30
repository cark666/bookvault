import { ProviderError, type ProviderName } from './provider.js';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface FetchJsonOptions {
  provider: ProviderName;
  timeoutMs: number;
  headers?: Record<string, string>;
  fetchImpl?: FetchLike;
}

/**
 * GET JSON con timeout y sin seguir redirecciones. Cualquier fallo se traduce a
 * ProviderError sin incluir la URL ni la respuesta cruda.
 */
export async function fetchJson(url: string, options: FetchJsonOptions): Promise<unknown> {
  const { provider, timeoutMs, headers, fetchImpl = fetch } = options;
  let response: Response;

  try {
    response = await fetchImpl(url, {
      headers: { Accept: 'application/json', ...headers },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    ) {
      throw new ProviderError(provider, 'timeout', 'El proveedor tardó demasiado');
    }

    throw new ProviderError(provider, 'network', 'No se pudo conectar con el proveedor');
  }

  if (!response.ok) {
    throw new ProviderError(
      provider,
      'http',
      `El proveedor respondió con ${response.status}`,
      response.status,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new ProviderError(provider, 'parse', 'El proveedor devolvió una respuesta ilegible');
  }
}
