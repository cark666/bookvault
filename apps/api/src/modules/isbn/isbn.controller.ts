import type { IsbnValidateRequest } from '@bookvault/shared';
import type { NextFunction, Request, Response } from 'express';

import { AppError } from '../../shared/errors.js';
import type { IsbnValidationService } from './isbn.service.js';

/**
 * Traduce el resultado del service a HTTP: los estados guardables responden
 * 200, `not_found` responde 404 con sus candidatos y los fallos usan el cuerpo
 * de error común.
 */
export function createIsbnController(service: IsbnValidationService) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await service.validate(req.body as IsbnValidateRequest);

      if (result.status === 'invalid_isbn') {
        next(new AppError('invalid_isbn', 400, 'El ISBN no es válido'));
        return;
      }

      if (result.status === 'providers_unavailable') {
        next(
          new AppError(
            'providers_unavailable',
            503,
            'Los proveedores de ISBN no están disponibles; inténtalo de nuevo',
          ),
        );
        return;
      }

      res.status(result.status === 'not_found' ? 404 : 200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
