import { isbnValidateRequestSchema } from '@bookvault/shared';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { toErrorResponse } from './errors.js';
import {
  validateBody,
  validateParams,
  validateQuery,
  validatedParams,
  validatedQuery,
} from './validate.js';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
});

const paramsSchema = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) });

function createTestApp() {
  const app = express();

  app.use(express.json());
  app.post('/test', validateBody(isbnValidateRequestSchema), (req: Request, res: Response) => {
    res.json(req.body);
  });
  app.get('/query', validateQuery(querySchema), (_req: Request, res: Response) => {
    res.json({ query: validatedQuery<z.infer<typeof querySchema>>(res), raw: _req.query });
  });
  app.get('/params/:id', validateParams(paramsSchema), (_req: Request, res: Response) => {
    res.json(validatedParams<z.infer<typeof paramsSchema>>(res));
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

describe('validateQuery', () => {
  it('aplica los valores por defecto sin reasignar req.query', async () => {
    const response = await request(createTestApp()).get('/query?page=2');

    expect(response.status).toBe(200);
    expect(response.body.query).toEqual({ page: 2 });
    expect(response.body.raw).toEqual({ page: '2' });
  });

  it('responde 400 cuando la query no cumple el esquema', async () => {
    const response = await request(createTestApp()).get('/query?page=0');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
  });
});

describe('validateParams', () => {
  it('guarda los params validados en res.locals', async () => {
    const id = '65f2b1c3d4e5f60718293a4b';
    const response = await request(createTestApp()).get(`/params/${id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id });
  });

  it('rechaza un param inválido antes de llegar al handler', async () => {
    const response = await request(createTestApp()).get('/params/no-es-un-id');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
  });
});
