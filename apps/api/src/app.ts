import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';

import { buildOpenApiDocument } from './docs/openapi.js';
import { createBooksRouter } from './modules/books/books.routes.js';
import type { BooksService } from './modules/books/books.service.js';
import { createDiscoveryRouter } from './modules/discovery/discovery.routes.js';
import type { DiscoveryService } from './modules/discovery/discovery.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createIsbnRouter } from './modules/isbn/isbn.routes.js';
import type { IsbnValidationService } from './modules/isbn/isbn.service.js';
import type { DbCheck } from './shared/db.js';
import { toErrorResponse } from './shared/errors.js';

export interface AppDependencies {
  checkDb: DbCheck;
  isbnService?: IsbnValidationService;
  booksService?: BooksService;
  discoveryService?: DiscoveryService;
  docs?: boolean;
  corsOrigin?: string;
  rateLimitMax?: number;
  isbnRateLimitMax?: number;
  discoveryRateLimitMax?: number;
  trustProxy?: boolean;
}

export function createApp({
  checkDb,
  isbnService,
  booksService,
  discoveryService,
  docs = false,
  corsOrigin = 'http://localhost:5173',
  rateLimitMax = 100,
  isbnRateLimitMax,
  discoveryRateLimitMax,
  trustProxy = false,
}: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');

  if (trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        callback(null, !origin || origin === corsOrigin);
      },
    }),
  );
  app.use(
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
  );
  app.use(express.json({ limit: '100kb' }));

  app.use('/health', createHealthRouter(checkDb));

  if (isbnService) {
    app.use(
      '/api/isbn',
      createIsbnRouter({
        service: isbnService,
        ...(isbnRateLimitMax !== undefined ? { rateLimitMax: isbnRateLimitMax } : {}),
      }),
    );
  }

  if (booksService) {
    app.use('/api/books', createBooksRouter({ service: booksService }));
  }

  if (discoveryService) {
    app.use(
      '/api/discovery',
      createDiscoveryRouter({
        service: discoveryService,
        ...(discoveryRateLimitMax !== undefined
          ? { rateLimitMax: discoveryRateLimitMax }
          : {}),
      }),
    );
  }

  if (docs) {
    const document = buildOpenApiDocument();

    app.get('/openapi.json', (_req: Request, res: Response) => {
      res.json(document);
    });
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(document));
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const { statusCode, body } = toErrorResponse(error);

    res.status(statusCode).json(body);
  });

  return app;
}
