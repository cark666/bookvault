import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from './app.js';

const checkDb = () => Promise.resolve(true);

describe('seguridad y límites', () => {
  it('añade las cabeceras de helmet', async () => {
    const response = await request(createApp({ checkDb })).get('/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBeDefined();
  });

  it('solo permite el origen configurado', async () => {
    const app = createApp({ checkDb, corsOrigin: 'https://biblioteca.example' });

    const permitido = await request(app)
      .get('/health')
      .set('Origin', 'https://biblioteca.example');
    const ajeno = await request(app).get('/health').set('Origin', 'https://otro.example');

    expect(permitido.headers['access-control-allow-origin']).toBe('https://biblioteca.example');
    expect(ajeno.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rechaza cuerpos mayores de 100 kb sin filtrar detalles', async () => {
    const app = createApp({ checkDb });

    const response = await request(app)
      .post('/health')
      .send({ datos: 'x'.repeat(120 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: {
        code: 'payload_too_large',
        message: 'El cuerpo de la petición es demasiado grande',
      },
    });
  });

  it('responde 400 invalid_json cuando el cuerpo no es JSON válido', async () => {
    const app = createApp({ checkDb });

    const response = await request(app)
      .post('/api/books')
      .set('Content-Type', 'application/json')
      .send('{ "title": ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'invalid_json',
        message: 'El cuerpo de la petición no es un JSON válido',
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/position|unexpected|body-parser/i);
  });

  it('responde 429 al superar el cupo', async () => {
    const app = createApp({ checkDb, rateLimitMax: 2 });

    await request(app).get('/health');
    await request(app).get('/health');
    const tercera = await request(app).get('/health');

    expect(tercera.status).toBe(429);
    expect(tercera.body.error.code).toBe('too_many_requests');
  });
});
