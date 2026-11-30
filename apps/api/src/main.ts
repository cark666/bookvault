import { createApp } from './app.js';
import { EnvError, parseEnv } from './config/env.js';
import { connectDb, createDbCheck, disconnectDb } from './shared/db.js';
import { createLogger } from './shared/logger.js';

async function main(): Promise<void> {
  const env = parseEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL);

  await connectDb(env.MONGODB_URI);

  const app = createApp({
    checkDb: createDbCheck(),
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
