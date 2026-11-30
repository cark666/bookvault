import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

import { AppError } from './errors.js';

/**
 * Valida el cuerpo con un esquema compartido y lo sustituye por el valor
 * parseado. Los detalles del error solo incluyen ruta y mensaje, nunca el valor
 * recibido.
 */
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));

      next(new AppError('validation_error', 400, 'Datos inválidos', { issues }));
      return;
    }

    req.body = result.data;
    next();
  };
}
