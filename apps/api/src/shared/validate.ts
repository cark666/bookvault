import type { RequestHandler, Response } from 'express';
import type { ZodType } from 'zod';

import { AppError } from './errors.js';

interface ValidationIssue {
  path: string;
  message: string;
}

function validationError(issues: ValidationIssue[]): AppError {
  return new AppError('validation_error', 400, 'Datos inválidos', { issues });
}

function issuesOf(error: { issues: Array<{ path: Array<string | number>; message: string }> }) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

/**
 * Valida el cuerpo con un esquema compartido y lo sustituye por el valor
 * parseado. Los detalles del error solo incluyen ruta y mensaje, nunca el valor
 * recibido.
 */
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(validationError(issuesOf(result.error)));
      return;
    }

    req.body = result.data;
    next();
  };
}

/**
 * Valida la query. En Express 5 `req.query` es un getter de solo lectura, así
 * que el resultado se guarda en `res.locals` y se lee con `validatedQuery`.
 */
export function validateQuery<T>(schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      next(validationError(issuesOf(result.error)));
      return;
    }

    res.locals.query = result.data;
    next();
  };
}

/**
 * Valida los params y los guarda en `res.locals.params`.
 */
export function validateParams<T>(schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      next(validationError(issuesOf(result.error)));
      return;
    }

    res.locals.params = result.data;
    next();
  };
}

export function validatedQuery<T>(res: Response): T {
  return res.locals.query as T;
}

export function validatedParams<T>(res: Response): T {
  return res.locals.params as T;
}
