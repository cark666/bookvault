# 02 — API: arranque, configuración y piezas compartidas

Este capítulo explica cómo nace la API, cómo valida su entorno, cómo conecta con Mongo, cómo
registra errores y cómo se construye la app Express. También cubre `/health`, la ruta más pequeña
y la mejor para entender el patrón de capas.

## 1. `main.ts`: el único archivo que arranca el servidor

`main.ts` es el punto de entrada real. Su responsabilidad es **componer** las piezas y escuchar.
No contiene reglas de negocio.

```ts
async function main(): Promise<void> {
  const env = parseEnv(process.env);            // 1. valida el entorno
  const logger = createLogger(env.LOG_LEVEL);   // 2. crea el logger

  await connectDb(env.MONGODB_URI);             // 3. conecta Mongo
  await ensureIsbnLookupIndexes();              // 4. crea índices de caché
  await ensureBookIndexes();                    // 5. crea índices de libros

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

  const booksService = createBooksService({
    repository: createBookRepository(),
    isbnService,
  });

  const app = createApp({
    checkDb: createDbCheck(),
    isbnService,
    booksService,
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
      void disconnectDb().finally(() => process.exit(0));
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
```

Por qué está así:

- **Composición explícita**: los servicios se crean con sus dependencias y se inyectan. Eso permite
  testear con dobles sin levantar Mongo ni proveedores.
- **Índices antes de escuchar**: si Mongo no está, la API falla al arrancar en vez de aceptar
  peticiones con la base a medias.
- **Cierre ordenado**: deja de aceptar peticiones, desconecta Mongo y sale con código 0.
- **Error de arranque**: `main().catch` distingue `EnvError` (mensaje útil sin valores) de cualquier
  otro fallo (mensaje genérico).

## 2. `config/env.ts`: el entorno como contrato

Las variables de entorno son texto y pueden faltar. `parseEnv` las valida con Zod al arrancar.

```ts
const portSchema = z
  .string()
  .regex(/^\d+$/, 'debe ser un número entero')
  .transform((value) => Number(value))
  .pipe(z.number().int().min(1).max(65535))
  .default('4000');

const mongoUriSchema = z
  .string()
  .min(1)
  .refine((value) => value.startsWith('mongodb://') || value.startsWith('mongodb+srv://'));
```

Puntos importantes:

- `transform` convierte el texto a número; `pipe` valida ya como número.
- `default` permite arrancar sin configurar todo en local.
- `safeParse` devuelve un resultado; si falla, se construye un mensaje con **nombre de variable y
  motivo**, nunca con el valor. Así no se filtran secretos en los logs.
- `EnvError` es un error propio para que `main.ts` sepa que puede mostrar el mensaje.

Variables: `NODE_ENV`, `PORT`, `MONGODB_URI`, `CORS_ORIGIN`, `LOG_LEVEL`, `PROVIDER_TIMEOUT_MS`,
`OPEN_LIBRARY_UA` y `GOOGLE_BOOKS_API_KEY` (opcional).

## 3. `shared/db.ts`: conexión y salud

La conexión se hace una vez:

```ts
export async function connectDb(uri: string): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
}
```

`createDbCheck` devuelve una función que responde `true` o `false` con timeout:

```ts
export function createDbCheck(timeoutMs = 1000, ping = defaultPing): DbCheck {
  return async () => {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        ping(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
        }),
      ]);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
}
```

Por qué `Promise.race`: si Mongo no responde, no se espera indefinidamente. El healthcheck debe
tardar como máximo un segundo. El `finally` evita dejar temporizadores vivos.

`createDbCheck` recibe `ping` inyectado para poder testear el caso lento sin Mongo real.

## 4. `shared/logger.ts`: logs sin secretos

```ts
export const REDACT_PATHS = ['req.headers.authorization', 'req.headers.cookie'];

export function createLogger(level: string, destination?: DestinationStream) {
  return pino({
    level,
    base: { service: 'bookvault-api' },
    redact: { paths: REDACT_PATHS, censor: '[redactado]' },
  }, destination);
}
```

Pino es un logger estructurado (JSON). `redact` sustituye cabeceras sensibles. El `destination`
opcional permite enviar los logs a un buffer en los tests.

## 5. `shared/errors.ts`: el traductor de errores

`AppError` es el error de dominio:

```ts
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
```

`toErrorResponse` decide qué se envía al cliente. Reconoce tres casos:

1. **`AppError`**: conserva código, estado y detalles controlados.
2. **JSON mal formado** (`entity.parse.failed` con 400): responde `400 invalid_json`.
3. **Cuerpo demasiado grande** (413): responde `413 payload_too_large`.
4. **Cualquier otra cosa**: `500 internal_error` con mensaje genérico.

```ts
function isJsonParseError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { type?: unknown };
  return candidate.type === 'entity.parse.failed' && httpStatusOf(error) === 400;
}
```

Este caso se añadió en la spec 005: antes, un JSON roto acababa en `500`. Se comprueba `type` **y**
estado para no convertir cualquier 400 ajeno en `invalid_json`.

Nunca se devuelve `error.message` de un error desconocido: podría contener una cadena de conexión o
una ruta interna.

## 6. `shared/validate.ts`: Zod en la frontera

`validateBody`, `validateQuery` y `validateParams` son middlewares que validan y sustituyen el dato
por el valor parseado.

```ts
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(validationError(issuesOf(result.error)));
      return;
    }

    req.body = result.data;
    next();
  };
}
```

Detalles:

- Los `issues` solo incluyen `path` y `message`; nunca el valor recibido.
- `validateQuery` guarda en `res.locals.query` porque Express 5 hace que `req.query` sea de solo
  lectura.
- `validateParams` guarda en `res.locals.params`.
- `validatedQuery` y `validatedParams` son helpers tipados para leerlos en el controlador.

## 7. `app.ts`: la app Express

`createApp` construye la app **sin** `listen`. Eso permite que Supertest la use sin abrir un puerto.

Orden de middleware:

```ts
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: (origin, callback) => callback(null, !origin || origin === corsOrigin) }));
app.use(rateLimit({
  windowMs: 60_000,
  limit: rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: { code: 'too_many_requests', message: 'Demasiadas peticiones' },
    });
  },
}));
app.use(express.json({ limit: '100kb' }));
app.use('/health', createHealthRouter(checkDb));
// /api/isbn y /api/books si sus servicios están inyectados
// /openapi.json y /docs si docs=true
app.use((error, _req, res, _next) => {
  const { statusCode, body } = toErrorResponse(error);
  res.status(statusCode).json(body);
});
```

Por qué este orden:

1. **Seguridad primero**: helmet y CORS antes de procesar nada.
2. **Rate limit antes del parser**: evita gastar CPU parseando cuerpos de peticiones limitadas.
3. **Parser antes de rutas**: los controladores necesitan `req.body`.
4. **Rutas después**: cada router monta sus validaciones.
5. **Handler de errores al final**: Express lo reconoce por tener cuatro argumentos.

`docs` se activa solo fuera de producción (`env.NODE_ENV !== 'production'`), como pide la política
de seguridad.

## 8. Módulo `health`: el patrón de capas en miniatura

### Service

```ts
export function resolveHealth(dbUp: boolean): HealthResponse {
  return dbUp ? { status: 'ok', db: 'up' } : { status: 'degraded', db: 'down' };
}
```

Es una función pura: sin HTTP, sin Mongo. Se puede testear en una línea.

### Controller

```ts
export function createHealthController(checkDb: DbCheck) {
  return async (_req: Request, res: Response): Promise<void> => {
    const dbUp = await checkDb();
    res.status(dbUp ? 200 : 503).json(resolveHealth(dbUp));
  };
}
```

El controlador traduce el resultado a HTTP. No decide qué es «sano»; eso está en el service.

### Routes

```ts
export function createHealthRouter(checkDb: DbCheck): Router {
  const router = Router();
  router.get('/', createHealthController(checkDb));
  return router;
}
```

### Tests

- `health.service.test.ts`: 200/503 lógico sin red.
- `app.test.ts`: 200 con `checkDb` que resuelve `true`, 503 con `false`, sin `x-powered-by`.
- `security.test.ts`: helmet, CORS, 413, 429 y JSON mal formado.
- `db.test.ts`: timeout de `createDbCheck`.
- `db.integration.test.ts`: conexión real con `mongodb-memory-server`.

## 9. Seguridad de esta capa

- **A02**: el entorno no se loguea con valores; `EnvError` solo muestra nombre y motivo.
- **A05**: helmet, CORS restringido, Swagger desactivado en producción.
- **A07**: rate limit global; el de ISBN es más estricto y se explica en el capítulo 03.
- **A09**: logs con `authorization` y `cookie` redactados; respuestas sin trazas.
- **A04**: body limitado a 100 kb y timeout de salud de 1 s.

## 10. Verificación

```bash
pnpm --filter @bookvault/api test src/app.test.ts src/security.test.ts src/shared/errors.test.ts
pnpm --filter @bookvault/api check
```

Comprobaciones manuales:

- `GET http://localhost:4000/health` → `200 {"status":"ok","db":"up"}`.
- Parar Mongo y repetir → `503 {"status":"degraded","db":"down"}`.
- `POST /api/books` con `{ "title": ` → `400 invalid_json`.
- `pnpm --filter @bookvault/api openapi:export` → documento válido.

Con esto ya se puede entrar en los dos módulos de negocio: ISBN (03) y libros (04).
