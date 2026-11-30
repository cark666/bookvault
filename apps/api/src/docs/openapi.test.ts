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

  it('sirve Swagger UI en /docs/', async () => {
    const app = createApp({ checkDb, docs: true });

    const response = await request(app).get('/docs/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('swagger');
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
