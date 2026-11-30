import {
  bookCreateRequestSchema,
  bookIdParamSchema,
  bookListQuerySchema,
  bookUpdateRequestSchema,
} from '@bookvault/shared';
import { Router } from 'express';

import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/validate.js';
import { createBooksController } from './books.controller.js';
import type { BooksService } from './books.service.js';

export interface BooksRouterOptions {
  service: BooksService;
}

/**
 * Rutas del catálogo. Las escrituras y lecturas comparten el rate limit global
 * de la aplicación; no se añade uno específico.
 */
export function createBooksRouter({ service }: BooksRouterOptions): Router {
  const router = Router();
  const controller = createBooksController(service);

  router.post('/', validateBody(bookCreateRequestSchema), controller.create);
  router.get('/', validateQuery(bookListQuerySchema), controller.list);
  router.get('/:id', validateParams(bookIdParamSchema), controller.findById);
  router.patch(
    '/:id',
    validateParams(bookIdParamSchema),
    validateBody(bookUpdateRequestSchema),
    controller.update,
  );
  router.delete('/:id', validateParams(bookIdParamSchema), controller.remove);

  return router;
}
