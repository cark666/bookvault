import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../app.js';

const checkDb = () => Promise.resolve(true);

describe('documentación OpenAPI', () => {
  it('publica /openapi.json válido con /health y sus respuestas', async () => {
    const app = createApp({ checkDb, docs: true });

    const response = await request(app).get('/openapi.json');

    expect(response.status).toBe(200);
    expect(response.body.openapi).toBe('3.1.0');
    expect(response.body.paths['/health'].get.responses['200']).toBeDefined();
    expect(response.body.paths['/health'].get.responses['503']).toBeDefined();
  });

  it('documenta POST /api/isbn/validate con body, estados y respuestas', async () => {
    const app = createApp({ checkDb, docs: true });

    const response = await request(app).get('/openapi.json');
    const operation = response.body.paths['/api/isbn/validate']?.post;

    expect(operation).toBeDefined();
    expect(operation.requestBody.required).toBe(true);
    expect(operation.requestBody.content['application/json'].schema.$ref).toBe(
      '#/components/schemas/IsbnValidateRequest',
    );
    expect(operation.requestBody.content['application/json'].example).toEqual({
      isbn: '9780306406157',
      title: 'El nombre de la rosa',
      authors: ['Umberto Eco'],
      publishedYear: 1980,
      publisher: 'Bompiani',
    });

    for (const statusCode of ['200', '400', '404', '429', '503']) {
      expect(operation.responses[statusCode]).toBeDefined();
    }

    const serialized = JSON.stringify(operation);
    for (const status of [
      'verified',
      'mismatch',
      'not_found',
      'no_isbn',
      'invalid_isbn',
    ]) {
      expect(serialized).toContain(status);
    }

    expect(JSON.stringify(operation.responses['404'])).toContain('not_found');
    expect(JSON.stringify(operation.responses['429'])).toContain('too_many_requests');
    expect(JSON.stringify(operation.responses['503'])).toContain('providers_unavailable');
    expect(serialized).not.toContain('@');
  });

  it('sirve Swagger UI en /docs/', async () => {
    const app = createApp({ checkDb, docs: true });

    const response = await request(app).get('/docs/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('swagger');
  });

  it('documenta el catálogo con sus cinco operaciones y errores', async () => {
    const app = createApp({ checkDb, docs: true });

    const response = await request(app).get('/openapi.json');
    const collection = response.body.paths['/api/books'];
    const item = response.body.paths['/api/books/{id}'];

    expect(collection.post).toBeDefined();
    expect(collection.get).toBeDefined();
    expect(item.get).toBeDefined();
    expect(item.patch).toBeDefined();
    expect(item.delete).toBeDefined();

    expect(collection.post.requestBody.content['application/json'].schema.$ref).toBe(
      '#/components/schemas/BookCreateRequest',
    );
    expect(item.patch.requestBody.content['application/json'].schema.$ref).toBe(
      '#/components/schemas/BookUpdateRequest',
    );

    for (const statusCode of ['201', '400', '409', '429', '503']) {
      expect(collection.post.responses[statusCode]).toBeDefined();
    }

    for (const statusCode of ['200', '400', '409', '429', '503']) {
      expect(item.patch.responses[statusCode]).toBeDefined();
    }

    expect(item.delete.responses['204']).toBeDefined();
    expect(item.get.responses['404']).toBeDefined();
    expect(item.get.parameters).toContainEqual(
      expect.objectContaining({ name: 'id', in: 'path', required: true }),
    );

    const queryNames = collection.get.parameters.map(
      (parameter: { name: string }) => parameter.name,
    );

    expect(queryNames).toEqual(['page', 'limit', 'q', 'status', 'sort']);

    const limit = collection.get.parameters.find(
      (parameter: { name: string }) => parameter.name === 'limit',
    );

    expect(limit.schema).toMatchObject({ default: 20, maximum: 100 });

    const serialized = JSON.stringify(response.body);
    expect(serialized).toContain('isbn_exists');
    expect(serialized).toContain('book_not_found');
    expect(serialized).toContain('providers_unavailable');

    expect(response.body.components.schemas.BookCreateRequest).toBeDefined();
    expect(response.body.components.schemas.BookUpdateRequest).toBeDefined();
    expect(response.body.components.schemas.BookResponse).toBeDefined();
    expect(response.body.components.schemas.BookListResponse).toBeDefined();
    expect(serialized).not.toContain('@');
  });

  it('documenta registrySynopsis en el endpoint ISBN', async () => {
    const app = createApp({ checkDb, docs: true });

    const response = await request(app).get('/openapi.json');
    const serialized = JSON.stringify(response.body.paths['/api/isbn/validate'].post);

    expect(serialized).toContain('registrySynopsis');
  });

  it('documenta la búsqueda externa con parámetros y respuestas', async () => {
    const app = createApp({ checkDb, docs: true });

    const response = await request(app).get('/openapi.json');
    const operation = response.body.paths['/api/discovery/search']?.get;

    expect(operation).toBeDefined();
    expect(
      operation.parameters.map((parameter: { name: string }) => parameter.name),
    ).toEqual(['q', 'by', 'page', 'limit']);

    for (const statusCode of ['200', '400', '429', '503']) {
      expect(operation.responses[statusCode]).toBeDefined();
    }

    expect(operation.responses['404']).toBeUndefined();

    const limit = operation.parameters.find(
      (parameter: { name: string }) => parameter.name === 'limit',
    );

    expect(limit.schema).toMatchObject({ default: 10, maximum: 40 });

    const serialized = JSON.stringify(operation);
    expect(serialized).toContain('providers');
    expect(serialized).toContain('alreadyInLibrary');
    expect(serialized).toContain('truncated');
    expect(serialized).toContain('degraded');
    expect(serialized).toContain('invalid_isbn');
    expect(serialized).not.toContain('@');
    expect(response.body.components.schemas.DiscoverySearchResponse).toBeDefined();
  });

  it('no expone la documentación si está desactivada', async () => {
    const app = createApp({ checkDb, docs: false });

    const [spec, ui] = await Promise.all([
      request(app).get('/openapi.json'),
      request(app).get('/docs/'),
    ]);

    expect(spec.status).toBe(404);
    expect(ui.status).toBe(404);
  });
});
