import { Router } from 'express';

import type { DbCheck } from '../../shared/db.js';
import { createHealthController } from './health.controller.js';

export function createHealthRouter(checkDb: DbCheck): Router {
  const router = Router();

  router.get('/', createHealthController(checkDb));

  return router;
}
