import type {
  DiscoveryResult,
  DiscoverySearchQuery,
  DiscoverySearchResponse,
} from '@bookvault/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../app.js';
import { AppError } from '../../shared/errors.js';
import type { DiscoveryService } from './discovery.service.js';

const checkDb = () => Promise.resolve(true);

const result: DiscoveryResult = {
  providers: ['open_library', 'google_books'],
  title: 'El nombre de la rosa',
  authors: ['Umberto Eco'],
  isbn13: '9780306406157',
  publishedYear: 1980,
  publisher: 'Bompiani',
  coverUrl: 'https://covers.openlibrary.org/b/id/123-M.jpg',
  alreadyInLibrary: false,
};

const page: DiscoverySearchResponse = {
  data: [result],
  meta: {
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
    truncated: false,
    degraded: false,
  },
};

const emptyPage: DiscoverySearchResponse = {
  data: [],
  meta: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
    truncated: false,
    degraded: false,
  },
};

class FakeDiscoveryService implements DiscoveryService {
  readonly calls: DiscoverySearchQuery[] = [];
  result: DiscoverySearchResponse = page;
  error: unknown = null;

  async search(query: DiscoverySearchQuery): Promise<DiscoverySearchResponse> {
    this.calls.push(query);

    if (this.error) {
      throw this.error;
    }

    return this.result;
  }
}

function appWith(service: FakeDiscoveryService, rateLimitMax?: number) {
  return createApp({
    checkDb,
    discoveryService: service,
    ...(rateLimitMax !== undefined ? { discoveryRateLimitMax: rateLimitMax } : {}),
  });
}

describe('GET /api/discovery/search', () => {
  it('responde 200 con la página y pasa la query validada y recortada', async () => {
    const service = new FakeDiscoveryService();
    const app = appWith(service);

    const response = await request(app)
      .get('/api/discovery/search')
      .query({ q: '  Eco  ', by: 'author', page: '2', limit: '20' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(page);
    expect(service.calls).toEqual([{ q: 'Eco', by: 'author', page: 2, limit: 20 }]);
  });

  it('aplica modo, página y límite por defecto', async () => {
    const service = new FakeDiscoveryService();
    service.result = emptyPage;
    const app = appWith(service);

    const response = await request(app).get('/api/discovery/search?q=Eco');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(emptyPage);
    expect(service.calls).toEqual([{ q: 'Eco', by: 'title', page: 1, limit: 10 }]);
  });

  it('rechaza una query vacía, inválida o con campos extra sin llamar al service', async () => {
    const service = new FakeDiscoveryService();
    const app = appWith(service);

    for (const query of [
      '/api/discovery/search',
      '/api/discovery/search?q=Eco&by=publisher',
      '/api/discovery/search?q=Eco&page=0',
      '/api/discovery/search?q=Eco&limit=41',
      '/api/discovery/search?q=Eco&extra=1',
    ]) {
      const response = await request(app).get(query);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('validation_error');
    }

    expect(service.calls).toEqual([]);
  });

  it('traduce invalid_isbn y providers_unavailable del service', async () => {
    const service = new FakeDiscoveryService();
    const app = appWith(service);

    service.error = new AppError('invalid_isbn', 400, 'El ISBN no es válido');
    const invalidIsbn = await request(app)
      .get('/api/discovery/search?q=9780306406158&by=isbn');

    expect(invalidIsbn.status).toBe(400);
    expect(invalidIsbn.body.error.code).toBe('invalid_isbn');

    service.error = new AppError('providers_unavailable', 503, 'Fuentes no disponibles');
    const unavailable = await request(app).get('/api/discovery/search?q=Eco');

    expect(unavailable.status).toBe(503);
    expect(unavailable.body.error.code).toBe('providers_unavailable');
  });

  it('aplica el rate limit específico y responde 429', async () => {
    const service = new FakeDiscoveryService();
    const app = appWith(service, 1);

    const first = await request(app).get('/api/discovery/search?q=Uno');
    const second = await request(app).get('/api/discovery/search?q=Dos');

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('too_many_requests');
    expect(service.calls).toHaveLength(1);
  });
});
