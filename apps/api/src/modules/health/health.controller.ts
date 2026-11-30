import type { Request, Response } from 'express';

import type { DbCheck } from '../../shared/db.js';
import { resolveHealth } from './health.service.js';

export function createHealthController(checkDb: DbCheck) {
  return async (_req: Request, res: Response): Promise<void> => {
    const dbUp = await checkDb();

    res.status(dbUp ? 200 : 503).json(resolveHealth(dbUp));
  };
}
