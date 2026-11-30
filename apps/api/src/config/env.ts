import { ISBN_PROVIDER_TIMEOUT_MS_DEFAULT } from '@bookvault/shared';
import { z } from 'zod';

const nodeEnvSchema = z.enum(['development', 'test', 'production'], {
  errorMap: () => ({ message: 'debe ser development, test o production' }),
});

const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'], {
  errorMap: () => ({ message: 'debe ser fatal, error, warn, info, debug o trace' }),
});

const portSchema = z
  .string({ required_error: 'es obligatoria', invalid_type_error: 'debe ser un número entero' })
  .regex(/^\d+$/, 'debe ser un número entero')
  .transform((value) => Number(value))
  .pipe(
    z
      .number()
      .int('debe ser un número entero')
      .min(1, 'debe estar entre 1 y 65535')
      .max(65535, 'debe estar entre 1 y 65535'),
  )
  .default('4000');

const mongoUriSchema = z
  .string({ required_error: 'es obligatoria', invalid_type_error: 'debe ser texto' })
  .min(1, 'es obligatoria')
  .refine((value) => value.startsWith('mongodb://') || value.startsWith('mongodb+srv://'), {
    message: 'debe empezar por mongodb:// o mongodb+srv://',
  });

const corsOriginSchema = z
  .string({ required_error: 'es obligatoria', invalid_type_error: 'debe ser texto' })
  .url('debe ser una URL válida')
  .default('http://localhost:5173');

const providerTimeoutSchema = z
  .string({ required_error: 'es obligatoria', invalid_type_error: 'debe ser un número entero' })
  .regex(/^\d+$/, 'debe ser un número entero')
  .transform((value) => Number(value))
  .pipe(
    z
      .number()
      .int('debe ser un número entero')
      .min(100, 'debe estar entre 100 y 30000 ms')
      .max(30000, 'debe estar entre 100 y 30000 ms'),
  )
  .default(String(ISBN_PROVIDER_TIMEOUT_MS_DEFAULT));

const openLibraryUaSchema = z
  .string({ invalid_type_error: 'debe ser texto' })
  .trim()
  .min(1, 'es obligatoria')
  .max(200, 'no puede superar 200 caracteres')
  .default('BookVault/0.1');

const googleBooksApiKeySchema = z
  .string({ invalid_type_error: 'debe ser texto' })
  .trim()
  .max(200, 'no puede superar 200 caracteres')
  .optional()
  .transform((value) => (value ? value : undefined));

const envSchema = z.object({
  NODE_ENV: nodeEnvSchema.default('development'),
  PORT: portSchema,
  MONGODB_URI: mongoUriSchema,
  CORS_ORIGIN: corsOriginSchema,
  LOG_LEVEL: logLevelSchema.default('info'),
  PROVIDER_TIMEOUT_MS: providerTimeoutSchema,
  OPEN_LIBRARY_UA: openLibraryUaSchema,
  GOOGLE_BOOKS_API_KEY: googleBooksApiKeySchema,
});

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EnvError';
  }
}

/**
 * Valida el entorno al arrancar. Los mensajes nombran la variable y el motivo,
 * nunca su valor, para no filtrar secretos en los logs.
 */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(raw);

  if (result.success) {
    return result.data;
  }

  const details = result.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');

  throw new EnvError(`Configuración de entorno inválida: ${details}`);
}
