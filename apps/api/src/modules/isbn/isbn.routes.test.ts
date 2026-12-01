import type { IsbnValidateRequest } from '@bookvault/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../app.js';
import type {
  IsbnLookupResult,
  IsbnValidationResult,
  IsbnValidationService,
} from './isbn.service.js';

const checkDb = () => Promise.resolve(true);
const isbn13 = '9780306406157';
const checkedAt = '2026-11-30T12:00:00.000Z';

const validBody = {
  isbn: '0-306-40615-2',
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  publishedYear: 1980,
  publisher: 'Bompiani',
};

const verified: IsbnValidationResult = {
  status: 'verified',
  isbn13,
  registryTitle: 'El nombre de la rosa',
  registryAuthors: ['Umberto Eco'],
  differences: [],
  candidates: [],
  checkedAt,
};

const mismatch: IsbnValidationResult = {
  ...verified,
  status: 'mismatch',
  differences: [
    {
      field: 'title',
      submitted: 'El nombre de la rosa',
      registry: 'El nombre de la rosa (edición especial)',
    },
  ],
};

const notFound: IsbnValidationResult = {
  status: 'not_found',
  isbn13,
  candidates: [],
  checkedAt,
};

const noIsbn: IsbnValidationResult = {
  status: 'no_isbn',
  isSelfPublished: true,
  noIsbnReason: 'old',
};

class FakeIsbnService implements IsbnValidationService {
  readonly calls: IsbnValidateRequest[] = [];

  constructor(private readonly result: IsbnValidationResult) {}

  async validate(request: IsbnValidateRequest): Promise<IsbnValidationResult> {
    this.calls.push(request);

    return this.result;
  }

  async lookup(_isbn13: string): Promise<IsbnLookupResult> {
    return { status: 'not_found', records: [], degraded: false };
  }
}

function appWith(result: IsbnValidationResult, rateLimitMax?: number) {
  const service = new FakeIsbnService(result);
  const app = createApp({
    checkDb,
    isbnService: service,
    ...(rateLimitMax !== undefined ? { isbnRateLimitMax: rateLimitMax } : {}),
  });

  return { app, service };
}

describe('POST /api/isbn/validate', () => {
  it('responde 200 con verified', async () => {
    const { app, service } = appWith(verified);

    const response = await request(app).post('/api/isbn/validate').send(validBody);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(verified);
    expect(service.calls).toEqual([validBody]);
  });

  it('responde 200 con mismatch', async () => {
    const { app } = appWith(mismatch);

    const response = await request(app).post('/api/isbn/validate').send(validBody);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(mismatch);
  });

  it('responde 200 con no_isbn', async () => {
    const { app } = appWith(noIsbn);

    const response = await request(app)
      .post('/api/isbn/validate')
      .send({ title: 'Libro antiguo', authors: [], noIsbnReason: 'old' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(noIsbn);
  });

  it('responde 404 con not_found y sus candidatos', async () => {
    const { app } = appWith(notFound);

    const response = await request(app).post('/api/isbn/validate').send(validBody);

    expect(response.status).toBe(404);
    expect(response.body).toEqual(notFound);
  });

  it('responde 400 con invalid_isbn sin detalles internos', async () => {
    const { app } = appWith({ status: 'invalid_isbn' });

    const response = await request(app)
      .post('/api/isbn/validate')
      .send({ ...validBody, isbn: '9780306406158' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'invalid_isbn', message: 'El ISBN no es válido' },
    });
  });

  it('responde 400 si el cuerpo no cumple el contrato y no llama al service', async () => {
    const { app, service } = appWith(verified);

    const response = await request(app)
      .post('/api/isbn/validate')
      .send({ isbn: '0-306-40615-2', authors: [] });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(service.calls).toEqual([]);
  });

  it('responde 503 con providers_unavailable', async () => {
    const { app } = appWith({ status: 'providers_unavailable' });

    const response = await request(app).post('/api/isbn/validate').send(validBody);

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: {
        code: 'providers_unavailable',
        message: 'Los proveedores de ISBN no están disponibles; inténtalo de nuevo',
      },
    });
  });

  it('aplica su propio rate limit más estricto que el global', async () => {
    const { app, service } = appWith(verified, 2);

    const primera = await request(app).post('/api/isbn/validate').send(validBody);
    const segunda = await request(app).post('/api/isbn/validate').send(validBody);
    const tercera = await request(app).post('/api/isbn/validate').send(validBody);

    expect(primera.status).toBe(200);
    expect(segunda.status).toBe(200);
    expect(tercera.status).toBe(429);
    expect(tercera.body).toEqual({
      error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
    });
    expect(service.calls).toHaveLength(2);
  });

  it('mantiene /health intacto con el endpoint montado', async () => {
    const { app } = appWith(verified);

    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', db: 'up' });
  });
});
