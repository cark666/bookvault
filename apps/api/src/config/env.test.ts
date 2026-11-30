import { describe, expect, it } from 'vitest';

import { parseEnv } from './env.js';

const baseEnv = {
  MONGODB_URI: 'mongodb://localhost:27017/bookvault',
};

describe('parseEnv', () => {
  it('aplica valores por defecto', () => {
    expect(parseEnv(baseEnv)).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      MONGODB_URI: 'mongodb://localhost:27017/bookvault',
      CORS_ORIGIN: 'http://localhost:5173',
      LOG_LEVEL: 'info',
      PROVIDER_TIMEOUT_MS: 3000,
      OPEN_LIBRARY_UA: 'BookVault/0.1',
      GOOGLE_BOOKS_API_KEY: undefined,
    });
  });

  it('acepta un entorno completo', () => {
    const env = parseEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      PORT: '8080',
      CORS_ORIGIN: 'https://biblioteca.example',
      LOG_LEVEL: 'warn',
      PROVIDER_TIMEOUT_MS: '5000',
      OPEN_LIBRARY_UA: 'BookVault/0.2 (test)',
      GOOGLE_BOOKS_API_KEY: 'clave-de-prueba',
    });

    expect(env.PORT).toBe(8080);
    expect(env.NODE_ENV).toBe('production');
    expect(env.LOG_LEVEL).toBe('warn');
    expect(env.PROVIDER_TIMEOUT_MS).toBe(5000);
    expect(env.OPEN_LIBRARY_UA).toBe('BookVault/0.2 (test)');
    expect(env.GOOGLE_BOOKS_API_KEY).toBe('clave-de-prueba');
  });

  it('trata una clave de Google vacía como ausente', () => {
    expect(parseEnv({ ...baseEnv, GOOGLE_BOOKS_API_KEY: '' }).GOOGLE_BOOKS_API_KEY).toBeUndefined();
  });

  it('falla si falta MONGODB_URI y nombra la variable', () => {
    expect(() => parseEnv({})).toThrowError(/MONGODB_URI/);
  });

  it('rechaza un PORT no numérico y nombra la variable', () => {
    expect(() => parseEnv({ ...baseEnv, PORT: 'cuatro mil' })).toThrowError(/PORT/);
  });

  it('rechaza un NODE_ENV desconocido', () => {
    expect(() => parseEnv({ ...baseEnv, NODE_ENV: 'prod' })).toThrowError(/NODE_ENV/);
  });

  it('rechaza un timeout no numérico o fuera de rango', () => {
    expect(() => parseEnv({ ...baseEnv, PROVIDER_TIMEOUT_MS: 'abc' })).toThrowError(
      /PROVIDER_TIMEOUT_MS/,
    );
    expect(() => parseEnv({ ...baseEnv, PROVIDER_TIMEOUT_MS: '0' })).toThrowError(
      /PROVIDER_TIMEOUT_MS/,
    );
  });

  it('no filtra valores secretos en el mensaje de error', () => {
    let message = '';

    try {
      parseEnv({
        MONGODB_URI: 'mongodb+srv://user:secreto@cluster.example/bookvault',
        PORT: 'x',
        GOOGLE_BOOKS_API_KEY: 'clave-secreta',
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain('PORT');
    expect(message).not.toContain('secreto');
    expect(message).not.toContain('clave-secreta');
  });
});
