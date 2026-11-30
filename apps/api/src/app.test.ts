import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from './app.js';

describe('GET /health', () => {
  it('devuelve 200 y el cuerpo sano cuando la base responde', async () => {
    const app = createApp({ checkDb: () => Promise.resolve(true) });

    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', db: 'up' });
  });

  it('devuelve 503 y el cuerpo degradado cuando la base falla', async () => {
    const app = createApp({ checkDb: () => Promise.resolve(false) });

    const response = await request(app).get('/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'degraded', db: 'down' });
  });

  it('no expone la tecnología del servidor', async () => {
    const app = createApp({ checkDb: () => Promise.resolve(true) });

    const response = await request(app).get('/health');

    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
