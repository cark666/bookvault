import { isbnValidateRequestSchema } from '@bookvault/shared';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';

import { validateBody } from '../../shared/validate.js';
import { createIsbnController } from './isbn.controller.js';
import type { IsbnValidationService } from './isbn.service.js';

export const ISBN_RATE_LIMIT_MAX = 10;

export interface IsbnRouterOptions {
  service: IsbnValidationService;
  rateLimitMax?: number;
}

/**
 * Ruta de validación. El rate limit específico es más estricto que el global
 * porque cada petición puede consumir cuota de los proveedores externos.
 */
export function createIsbnRouter({
  service,
  rateLimitMax = ISBN_RATE_LIMIT_MAX,
}: IsbnRouterOptions): Router {
  const router = Router();

  router.post(
    '/validate',
    rateLimit({
      windowMs: 60_000,
      limit: rateLimitMax,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req: Request, res: Response) => {
        res.status(429).json({
          error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
        });
      },
    }),
    validateBody(isbnValidateRequestSchema),
    createIsbnController(service),
  );

  return router;
}
