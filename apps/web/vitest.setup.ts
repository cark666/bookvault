import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom no implementa el scroll; React Router lo usa al restaurar la posición.
Object.defineProperty(window, 'scrollTo', { value: () => {}, writable: true });

/**
 * El `Request` de Node (undici) rechaza el `AbortSignal` de jsdom al navegar con
 * el router de datos. Ninguna ruta usa loaders ni actions, así que basta con un
 * contenedor mínimo que conserve URL, método, cabeceras y señal.
 */
class TestRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly signal: AbortSignal | undefined;

  constructor(input: string | URL, init: RequestInit = {}) {
    this.url = typeof input === 'string' ? input : input.toString();
    this.method = init.method ?? 'GET';
    this.headers = new Headers(init.headers);
    this.signal = init.signal ?? undefined;
  }
}

Object.defineProperty(globalThis, 'Request', {
  value: TestRequest as unknown as typeof Request,
  writable: true,
  configurable: true,
});

afterEach(() => {
  cleanup();
});
