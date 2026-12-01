import {
  ApiError,
  INVALID_RESPONSE,
  NETWORK_ERROR,
  TIMEOUT_ERROR,
  parseErrorEnvelope,
} from './api-error';

/** Tiempo máximo de una petición antes de abortarla. */
export const HTTP_TIMEOUT_MS = 15_000;

const DEFAULT_API_URL = 'http://localhost:4000';

/**
 * Única URL de salida de red. Sin `VITE_API_URL`, se usa la API local.
 * El navegador nunca habla directamente con los proveedores de ISBN.
 */
export function apiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL;
  const value =
    typeof configured === 'string' && configured.trim() !== ''
      ? configured.trim()
      : DEFAULT_API_URL;

  return value.replace(/\/+$/, '');
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface HttpRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  /**
   * Estados que no son 2xx pero devuelven un cuerpo del contrato y se tratan
   * como éxito. La validación de ISBN responde `404` cuando no encuentra el
   * registro y ese cuerpo describe el resultado, no un fallo.
   */
  acceptStatuses?: readonly number[];
}

function decodeJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Petición JSON a la API. Devuelve el cuerpo sin validar (cada módulo aplica su
 * esquema compartido) y traduce cualquier fallo a `ApiError`.
 */
export async function httpJson(
  path: string,
  {
    method = 'GET',
    body,
    signal,
    timeoutMs = HTTP_TIMEOUT_MS,
    acceptStatuses = [],
  }: HttpRequestOptions = {},
): Promise<unknown> {
  const controller = new AbortController();
  const url = `${apiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 204) {
      return null;
    }

    const text = await response.text();
    const payload = text === '' ? undefined : decodeJson(text);

    if (!response.ok && !acceptStatuses.includes(response.status)) {
      throw (
        parseErrorEnvelope(payload, response.status) ?? new ApiError('http_error', response.status)
      );
    }

    if (payload === undefined) {
      throw new ApiError(INVALID_RESPONSE, response.status);
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(timedOut ? TIMEOUT_ERROR : NETWORK_ERROR, 0);
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', forwardAbort);
  }
}
