import type {
  BookCreateRequest,
  BookIdParam,
  BookListQuery,
  BookUpdateRequest,
} from '@bookvault/shared';
import type { NextFunction, Request, Response } from 'express';

import { validatedParams, validatedQuery } from '../../shared/validate.js';
import type { BooksService } from './books.service.js';

/**
 * Controladores del catálogo: traducen el resultado del service a HTTP. No
 * contienen reglas de negocio; los errores pasan por el handler global.
 */
export function createBooksController(service: BooksService) {
  return {
    create: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const book = await service.create(req.body as BookCreateRequest);

        res.status(201).json({ data: book });
      } catch (error) {
        next(error);
      }
    },

    list: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.list(validatedQuery<BookListQuery>(res));

        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    findById: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { id } = validatedParams<BookIdParam>(res);
        const book = await service.findById(id);

        res.status(200).json({ data: book });
      } catch (error) {
        next(error);
      }
    },

    update: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { id } = validatedParams<BookIdParam>(res);
        const book = await service.update(id, req.body as BookUpdateRequest);

        res.status(200).json({ data: book });
      } catch (error) {
        next(error);
      }
    },

    remove: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { id } = validatedParams<BookIdParam>(res);

        await service.delete(id);
        res.status(204).end();
      } catch (error) {
        next(error);
      }
    },
  };
}
