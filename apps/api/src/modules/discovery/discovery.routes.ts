import { DISCOVERY_RATE_LIMIT_MAX, discoverySearchQuerySchema } from '@bookvault/shared';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';

import { validateQuery } from '../../shared/validate.js';
import { createDiscoveryController } from './discovery.controller.js';
import type { DiscoveryService } from './discovery.service.js';

export interface DiscoveryRouterOptions {
  service: DiscoveryService;
  rateLimitMax?: number;
}

/**
 * Ruta de descubrimiento. El rate limit es más estricto que el global porque
 * cada petición puede consumir cuota de dos proveedores externos.
 */
export function createDiscoveryRouter({
  service,
  rateLimitMax = DISCOVERY_RATE_LIMIT_MAX,
}: DiscoveryRouterOptions): Router {
  const router = Router();
  const controller = createDiscoveryController(service);

  router.get(
    '/search',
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
    validateQuery(discoverySearchQuerySchema),
    controller,
  );

  return router;
}
