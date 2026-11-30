import { createApp } from './app.js';
import { EnvError, parseEnv } from './config/env.js';
import { ensureIsbnLookupIndexes } from './modules/isbn/isbn.model.js';
import { createIsbnCacheRepository } from './modules/isbn/isbn.repository.js';
import { createIsbnValidationService } from './modules/isbn/isbn.service.js';
import { createGoogleBooksProvider } from './modules/isbn/providers/google-books.js';
import { createOpenLibraryProvider } from './modules/isbn/providers/open-library.js';
import { connectDb, createDbCheck, disconnectDb } from './shared/db.js';
import { createLogger } from './shared/logger.js';

async function main(): Promise<void> {
  const env = parseEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL);

  await connectDb(env.MONGODB_URI);
  await ensureIsbnLookupIndexes();

  const isbnService = createIsbnValidationService({
    cache: createIsbnCacheRepository(),
    openLibrary: createOpenLibraryProvider({
      timeoutMs: env.PROVIDER_TIMEOUT_MS,
      userAgent: env.OPEN_LIBRARY_UA,
    }),
    googleBooks: createGoogleBooksProvider({
      timeoutMs: env.PROVIDER_TIMEOUT_MS,
      ...(env.GOOGLE_BOOKS_API_KEY ? { apiKey: env.GOOGLE_BOOKS_API_KEY } : {}),
    }),
  });

  const app = createApp({
    checkDb: createDbCheck(),
    isbnService,
    docs: env.NODE_ENV !== 'production',
    corsOrigin: env.CORS_ORIGIN,
    trustProxy: env.NODE_ENV === 'production',
  });

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, 'API escuchando');
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'cerrando la API');

    server.close(() => {
      void disconnectDb().finally(() => {
        process.exit(0);
      });
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  const message =
    error instanceof EnvError ? error.message : 'No se pudo arrancar la API: revisa los logs';

  console.error(message);
  process.exit(1);
});
