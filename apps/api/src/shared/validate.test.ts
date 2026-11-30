import { isbnValidateRequestSchema } from '@bookvault/shared';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { toErrorResponse } from './errors.js';
import { validateBody } from './validate.js';

function createTestApp() {
  const app = express();

  app.use(express.json());
  app.post('/test', validateBody(isbnValidateRequestSchema), (req: Request, res: Response) => {
    res.json(req.body);
  });
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const { statusCode, body } = toErrorResponse(error);

    res.status(statusCode).json(body);
  });

  return app;
}

describe('validateBody', () => {
  it('deja pasar un cuerpo válido y aplica los valores por defecto', async () => {
    const response = await request(createTestApp()).post('/test').send({
      title: 'Libro antiguo',
      noIsbnReason: 'old',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      title: 'Libro antiguo',
      authors: [],
      noIsbnReason: 'old',
    });
  });

  it('responde 400 con código y detalles cuando el cuerpo no cumple el esquema', async () => {
    const response = await request(createTestApp()).post('/test').send({
      title: 'Libro sin motivo',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(response.body.error.message).toBe('Datos inválidos');
    expect(response.body.error.details.issues).toContainEqual({
      path: 'noIsbnReason',
      message: 'es obligatorio cuando no hay ISBN',
    });
  });

  it('no filtra valores del cuerpo en los detalles del error', async () => {
    const response = await request(createTestApp()).post('/test').send({
      title: 'Libro',
      authors: [],
      noIsbnReason: 'old',
      secreto: 'valor-que-no-debe-salir',
    });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toContain('valor-que-no-debe-salir');
  });
});
