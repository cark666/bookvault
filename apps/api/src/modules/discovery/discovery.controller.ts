import type { DiscoverySearchQuery } from '@bookvault/shared';
import type { NextFunction, Request, Response } from 'express';

import { validatedQuery } from '../../shared/validate.js';
import type { DiscoveryService } from './discovery.service.js';

/** Traduce el resultado del service a 200 y deja los errores al handler global. */
export function createDiscoveryController(service: DiscoveryService) {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await service.search(validatedQuery<DiscoverySearchQuery>(res));

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
