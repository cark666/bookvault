# 03 — Paso a paso de la construcción

Orden real de la sesión del 30/11/2026. Cada paso indica qué problema resuelve, por qué se hizo
así, el código mínimo completo y cómo comprobarlo.

> Si sigues esto desde cero, hazlo en orden: cada paso depende del anterior.

## Paso 0: preparar el entorno

**Qué problema resuelve:** sin Node, pnpm y Docker no se puede ejecutar nada.
**Por qué así:** son las herramientas del stack acordado; no se añaden alternativas.
**Resultado esperado:** `node -v`, `pnpm -v` y `docker --version` responden.

Instrucciones completas en [`01_SETUP.md`](./01_SETUP.md).

---

## Paso 1: monorepo raíz

**Qué problema resuelve:** organizar API, contratos y (después) web en un solo repositorio con
una única orden de verificación.
**Por qué así y no de otra forma:** se acordó pnpm workspaces para compartir contratos sin
publicar paquetes. Alternativa descartada: tres repos separados (obliga a publicar `shared`).
**Resultado esperado:** `pnpm install` crea un solo lockfile y reconoce el workspace.

### Instrucciones

1. Crea `package.json` en la raíz.
2. Crea `pnpm-workspace.yaml`.
3. Crea `tsconfig.base.json` con los flags estrictos.
4. Añade `.gitignore`, `.npmrc`, `.prettierrc.json` y `eslint.config.js`.

### Código

```json
// Archivo: package.json
{
  "name": "bookvault",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.34.9",
  "engines": { "node": ">=24.0.0 <25" },
  "scripts": {
    "dev": "pnpm -r --parallel --if-present dev",
    "build": "pnpm -r --if-present build",
    "test": "pnpm -r --if-present test",
    "typecheck": "pnpm -r --if-present typecheck",
    "lint": "eslint .",
    "check": "pnpm -r --if-present typecheck && pnpm -r --if-present lint && pnpm lint"
  },
  "devDependencies": {
    "@eslint/js": "^9.0.0",
    "eslint": "^9.0.0",
    "globals": "^15.0.0",
    "prettier": "^3.0.0",
    "typescript": "^5.7.0",
    "typescript-eslint": "^8.0.0"
  }
}
```

```yaml
# Archivo: pnpm-workspace.yaml
packages:
  - apps/*
  - packages/*

# pnpm 10 bloquea los scripts de instalación salvo autorización explícita.
onlyBuiltDependencies:
  - esbuild
```

```json
// Archivo: tsconfig.base.json (extracto de los flags que importan)
{
  "compilerOptions": {
    "target": "ES2024",
    "module": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,
    "noEmit": true
  }
}
```

> 💡 **Nota para aprendices:** `"type": "module"` activa los `import` modernos. Con
> `module: NodeNext`, al importar un archivo local hay que escribir la extensión `.js` aunque
> el archivo sea `.ts`; no es un error, es cómo resuelve Node.
> ⚠️ **Errores comunes:** si `pnpm -v` muestra una versión distinta a la fijada, pnpm la cambia
> sola al ejecutar dentro del proyecto.

**Verificación:** `pnpm install` termina y `pnpm -r ls --depth -1` lista `bookvault`.
**Fundamentos:** [workspaces y lockfile](./04_CONCEPTOS.md#monorepo-y-workspaces).

---

## Paso 2: contratos compartidos (`@bookvault/shared`)

**Qué problema resuelve:** definir una sola vez la forma de la respuesta de salud para que API
y tests (y mañana la web) no la dupliquen.
**Por qué así y no de otra forma:** Zod valida en ejecución y deduce el tipo; un `interface`
de TypeScript no valida los datos reales. Alternativa descartada: tipos manuales + validación
a mano.
**Resultado esperado:** tests del esquema en verde.

### Instrucciones

1. Crea `packages/shared/package.json` con `zod` y `vitest`.
2. Escribe primero el test `src/schemas/health.test.ts` (debe fallar).
3. Escribe el esquema `src/schemas/health.ts` y exporta todo en `src/index.ts`.
4. Añade `tsconfig.json` y `tsconfig.build.json`.

### Código

```ts
// Archivo: packages/shared/src/schemas/health.ts
import { z } from 'zod';

export const dbStatusSchema = z.enum(['up', 'down']);
export const healthStatusSchema = z.enum(['ok', 'degraded']);

export const healthResponseSchema = z
  .object({
    status: healthStatusSchema,
    db: dbStatusSchema,
  })
  .strict() // rechaza campos que no estén en el contrato
  .refine((value) => (value.status === 'ok') === (value.db === 'up'), {
    // evita combinaciones imposibles: ok con la base caída
    message: 'El estado "ok" exige la base de datos "up"; "degraded" exige "down"',
    path: ['status'],
  });

export type HealthResponse = z.infer<typeof healthResponseSchema>;
```

```ts
// Archivo: packages/shared/src/index.ts
export * from './schemas/health.js';
```

> 💡 **Nota:** `.strict()` es lo que impide que mañana alguien añada `version` a la respuesta
> sin darse cuenta de que está cambiando el contrato.

**Verificación:** `pnpm --filter @bookvault/shared test` → 5 tests en verde.
**Fundamentos:** [validación en ejecución](./04_CONCEPTOS.md#tipos-no-validan-datos).

---

## Paso 3: entorno validado

**Qué problema resuelve:** arrancar con una configuración incompleta provoca fallos extraños en
la primera petición, con pistas falsas.
**Por qué así y no de otra forma:** Zod falla al arrancar y su mensaje nombra la variable, nunca
el valor. Alternativa descartada: leer `process.env.PORT` y confiar en que exista.
**Resultado esperado:** 6 tests de entorno en verde y ningún secreto en el mensaje de error.

### Instrucciones

1. Test primero: válido, completo, falta `MONGODB_URI`, `PORT` no numérico, `NODE_ENV`
   desconocido y un caso con una URI con contraseña.
2. Implementa `parseEnv` en `apps/api/src/config/env.ts`.

### Código

```ts
// Archivo: apps/api/src/config/env.ts (extracto esencial)
import { z } from 'zod';

const portSchema = z
  .string({ required_error: 'es obligatoria' })
  .regex(/^\d+$/, 'debe ser un número entero')
  .transform((value) => Number(value)) // texto -> número
  .pipe(z.number().int().min(1).max(65535))
  .default('4000');

const mongoUriSchema = z
  .string({ required_error: 'es obligatoria' })
  .refine((value) => value.startsWith('mongodb://') || value.startsWith('mongodb+srv://'), {
    message: 'debe empezar por mongodb:// o mongodb+srv://',
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: portSchema,
  MONGODB_URI: mongoUriSchema,
  CORS_ORIGIN: z.string().url().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

export function parseEnv(raw: Record<string, string | undefined>) {
  const result = envSchema.safeParse(raw);
  if (result.success) return result.data;

  // Solo nombre de variable y motivo: nunca el valor (puede ser un secreto).
  const details = result.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');

  throw new Error(`Configuración de entorno inválida: ${details}`);
}
```

**Verificación:** `pnpm --filter @bookvault/api test` incluye los 6 tests de `env.test.ts`.
**Fundamentos:** [`safeParse`](./04_CONCEPTOS.md#parse-vs-safeparse) y
[transformaciones](./04_CONCEPTOS.md#transformacion-vs-validacion).

---

## Paso 4: comprobación de base, logger y errores

**Qué problema resuelve:** la salud necesita saber si Mongo responde **sin colgarse** si el
servidor está colgado, y los errores no deben filtrar detalles internos.
**Por qué así y no de otra forma:** `Promise.race` con un temporizador convierte "lento" en
"caído" en un tiempo acotado. Alternativa descartada: `readyState` de Mongoose, que puede decir
"conectado" con el servidor sin responder.
**Resultado esperado:** 7 tests (3 de `db`, 3 de `errors`, 1 de `logger`).

### Código

```ts
// Archivo: apps/api/src/shared/db.ts (función clave)
export function createDbCheck(timeoutMs = 1000, ping: () => Promise<unknown> = defaultPing) {
  return async (): Promise<boolean> => {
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
      return false; // caída y lentitud se tratan igual
    } finally {
      clearTimeout(timer); // no dejar temporizadores vivos
    }
  };
}
```

```ts
// Archivo: apps/api/src/shared/logger.ts
import pino, { type DestinationStream } from 'pino';

export const REDACT_PATHS = ['req.headers.authorization', 'req.headers.cookie'];

export function createLogger(level: string, destination?: DestinationStream) {
  return pino(
    {
      level,
      base: { service: 'bookvault-api' },
      redact: { paths: REDACT_PATHS, censor: '[redactado]' }, // A09: nada de tokens en logs
    },
    destination,
  );
}
```

```ts
// Archivo: apps/api/src/shared/errors.ts (extracto)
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

export function toErrorResponse(error: unknown) {
  if (error instanceof AppError) {
    return { statusCode: error.statusCode, body: { error: { code: error.code, message: error.message } } };
  }
  // Cualquier error no controlado: 500 genérico, sin mensaje interno.
  return { statusCode: 500, body: { error: { code: 'internal_error', message: 'Error interno del servidor' } } };
}
```

> 💡 **Nota:** el `finally` con `clearTimeout` parece un detalle menor, pero sin él cada
> comprobación deja un temporizador de 1 s vivo; en un bucle de salud eso se acumula.

**Verificación:** tests de `db.test.ts`, `errors.test.ts` y `logger.test.ts`.

---

## Paso 5: app y `/health`

**Qué problema resuelve:** exponer el estado del servicio de forma comprobable y testeable sin
levantar un puerto real.
**Por qué así y no de otra forma:** `createApp` recibe `checkDb` (inyección de dependencias);
así los tests simulan 200 y 503 en milisegundos. Alternativa descartada: `app.listen()` en los
tests, que abre puertos y deja procesos.
**Resultado esperado:** 3 tests de app en verde.

### Código

```ts
// Archivo: apps/api/src/app.ts (extracto)
import express from 'express';
import { createHealthRouter } from './modules/health/health.routes.js';
import { toErrorResponse } from './shared/errors.js';

export function createApp({ checkDb, docs = false }: { checkDb: DbCheck; docs?: boolean }) {
  const app = express();

  app.disable('x-powered-by'); // no anunciar el framework
  app.use(express.json({ limit: '100kb' }));

  app.use('/health', createHealthRouter(checkDb));

  // Handler de errores: 4 parámetros obligatorios para que Express lo reconozca.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const { statusCode, body } = toErrorResponse(error);
    res.status(statusCode).json(body);
  });

  return app;
}
```

```ts
// Archivo: apps/api/src/modules/health/health.service.ts
import type { HealthResponse } from '@bookvault/shared';

export function resolveHealth(dbUp: boolean): HealthResponse {
  return dbUp ? { status: 'ok', db: 'up' } : { status: 'degraded', db: 'down' };
}
```

**Verificación:** `pnpm --filter @bookvault/api test` → `app.test.ts` con 200, 503 y ausencia de
`x-powered-by`.
**Fundamentos:** [inyección de dependencias](./04_CONCEPTOS.md#inyeccion-de-dependencias).

---

## Paso 6: OpenAPI desde Zod

**Qué problema resuelve:** documentar la API sin escribir YAML a mano que se desincronice.
**Por qué así y no de otra forma:** `zod-to-openapi` genera el documento desde el mismo esquema.
Alternativa descartada: anotaciones JSDoc con `swagger-jsdoc`.
**Resultado esperado:** `/openapi.json` con `openapi: 3.1.0` y `/docs/` con Swagger UI.

### Código

```ts
// Archivo: apps/api/src/docs/openapi.ts (extracto)
import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

extendZodWithOpenApi(z); // OBLIGATORIO antes de usar el registro

const registry = new OpenAPIRegistry();
const healthResponse = registry.register('HealthResponse', z.object({ status: z.enum(['ok','degraded']), db: z.enum(['up','down']) }));

registry.registerPath({
  method: 'get',
  path: '/health',
  responses: {
    200: { description: 'Operativo', content: { 'application/json': { schema: healthResponse } } },
    503: { description: 'Base no disponible', content: { 'application/json': { schema: healthResponse } } },
  },
});

export function buildOpenApiDocument(): object {
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: { title: 'BookVault API', version: '0.1.0' },
    servers: [{ url: 'http://localhost:4000' }],
  });
}
```

> ⚠️ Sin `extendZodWithOpenApi` verás `zodSchema.openapi is not a function`. Está documentado en
> `05_ERRORES_Y_SOLUCIONES.md` (#1).

**Verificación:** `GET /openapi.json` en test devuelve 200; con `docs: false`, 404.
**Fundamentos:** [por qué el tipo se anota como `object`](./04_CONCEPTOS.md#tipos-no-portables).

---

## Paso 7: seguridad y límites

**Qué problema resuelve:** una API sin cabeceras, sin CORS acotado y sin límite de peticiones es
un blanco fácil (OWASP A05, A07).
**Por qué así y no de otra forma:** CORS con callback comprueba el origen y **no emite** la
cabecera a desconocidos; una cadena fija la emite siempre.
**Resultado esperado:** 4 tests de seguridad en verde.

### Código

```ts
// Archivo: apps/api/src/app.ts (orden de middleware)
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, !origin || origin === corsOrigin);
    },
  }),
);
app.use(rateLimit({
  windowMs: 60_000,
  limit: rateLimitMax,
  handler: (_req, res) => {
    res.status(429).json({ error: { code: 'too_many_requests', message: 'Demasiadas peticiones' } });
  },
}));
app.use(express.json({ limit: '100kb' }));
```

**Verificación:** `security.test.ts` comprueba `nosniff`, origen permitido/denegado, 413 y 429.
**Fundamentos:** [cadena de middleware](./04_CONCEPTOS.md#middleware-en-cadena).

---

## Paso 8: MongoDB en Docker (hecho)

**Qué problema resuelve:** una base reproducible que conserva datos entre reinicios.
**Por qué así y no de otra forma:** contenedor con volumen nombrado, sin instalar Mongo en el
sistema. Alternativa descartada: Mongo nativo (más pasos y versiones distintas por máquina).
**Resultado esperado:** `docker compose ps` muestra el contenedor `healthy` y los datos
sobreviven a `docker compose restart mongo`.

### Código

```yaml
# Archivo: docker-compose.yml
services:
  mongo:
    image: mongo:7
    container_name: bookvault-mongo
    restart: unless-stopped
    ports:
      - '127.0.0.1:27018:27017' # 27018 fuera: el servicio MongoDB de Windows usa 27017
    volumes:
      - bookvault-mongo-data:/data/db # persistencia
    healthcheck:
      test: ['CMD', 'mongosh', '--quiet', '--eval', "db.adminCommand('ping').ok"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  bookvault-mongo-data:
```

**Verificación (hecha):** `docker compose ps` muestra `healthy`; un documento insertado en una
colección temporal sigue ahí tras `docker compose restart mongo` y luego se elimina.
Nota: el contenedor publica en **27018** porque el servicio de Windows `MongoDB` usa 27017.

---

## Paso 9: la interfaz de la biblioteca (spec 004)

**Qué problema resuelve:** la API ya permitía crear y consultar libros, pero solo desde `curl`.
La spec 004 añade la aplicación web que usa una persona real: listado, ficha, alta, edición,
borrado y comprobación de ISBN.

**Por qué así y no de otra forma:** React 19 + Vite + React Router 7 + TanStack Query 5 y CSS
Modules, con los esquemas de `@bookvault/shared` como única fuente de validación. Alternativa
descartada: un framework con servidor propio (Next.js), que añade despliegue y estado que este
proyecto de un solo usuario no necesita.

**Resultado esperado:** la SPA arranca en `http://localhost:5173`, consume `VITE_API_URL` y nunca
llama a Open Library ni a Google Books desde el navegador.

### Estructura mínima

```tsx
// Archivo: apps/web/src/router.tsx
export const routes = [
  {
    element: <AppShell />, // barra superior + <Outlet /> + foco de ruta
    children: [
      { path: '/', element: <ListPage /> },
      { path: '/books/new', element: <FormPage mode="create" /> },
      { path: '/books/:id', element: <DetailPage /> },
      { path: '/books/:id/edit', element: <FormPage mode="edit" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
```

```ts
// Archivo: apps/web/src/lib/http.ts (idea)
// Toda petición sale por aquí: base VITE_API_URL, timeout, abort y validación del sobre de error.
const response = await fetch(`${API_URL}${path}`, { signal, headers });
if (!response.ok) throw await toApiError(response); // nunca se pinta el mensaje crudo
```

`@bookvault/shared` se consume compilado: los scripts de web ejecutan
`pnpm --filter @bookvault/shared build` antes de `dev`, `test`, `typecheck` y `build`.

> 💡 **Nota para aprendices:** el listado guarda búsqueda, estado, orden y página en la URL. La URL
> es la fuente de verdad: recargar o usar atrás/adelante restaura la misma pantalla.
> ⚠️ **Errores comunes:** llamar a los proveedores desde el navegador, duplicar esquemas Zod o
> confiar en la validación del cliente. La API siempre vuelve a validar.

**Verificación:** `pnpm --filter @bookvault/web test`, `check` y `build` en verde; con la API y
Mongo levantados, recorrer alta, ficha, edición y borrado sin errores de consola.

**Fundamentos:** [estado de servidor y de formulario](./04_CONCEPTOS.md#estado-de-servidor-vs-estado-de-formulario).

---

## Paso 10: cambios sin guardar, foco y movimiento reducido (T9)

**Qué problema resuelve:** perder un formulario a medio rellenar al pulsar «Cancelar», recargar o
cerrar la pestaña; y dos fallos de accesibilidad: el anillo del `h1` aparecía al cargar y el foco
se perdía al entrar en la ficha porque su título se pinta después de los esqueletos.

**Por qué así y no de otra forma:** `useBlocker` es la API de React Router 7 para interceptar
navegación interna en un router de datos; `beforeunload` cubre recarga y cierre, que el router no
controla. Alternativa descartada: `window.confirm`, que rompe el minimalismo y no se puede probar
con Testing Library.

**Resultado esperado:** al salir con cambios aparece «Tienes cambios sin guardar» con «Salir sin
guardar» y «Seguir editando»; guardar no dispara la guardia; la ficha enfoca su `h1` cuando termina
de cargar; `prefers-reduced-motion` deja las transiciones en `0.01ms`.

### Código

```ts
// Archivo: apps/web/src/features/books/form/form-values.ts
// El interruptor noIsbn vive fuera de react-hook-form, así que isDirty no lo ve.
export function hasUnsavedChanges(isDirty: boolean, noIsbn: boolean, initialNoIsbn: boolean) {
  return isDirty || noIsbn !== initialNoIsbn;
}
```

```ts
// Archivo: apps/web/src/lib/use-unsaved-changes.ts
import { useBlocker, useBeforeUnload } from 'react-router';

export function useUnsavedChanges(shouldBlock: boolean | (() => boolean)) {
  const blocker = useBlocker(shouldBlock); // navegación interna (atrás, enlaces, navigate)

  useBeforeUnload((event) => {
    const active = typeof shouldBlock === 'function' ? shouldBlock() : shouldBlock;
    if (!active) return;
    event.preventDefault();
    event.returnValue = ''; // el navegador muestra su confirmación nativa
  }, { capture: true });

  return blocker;
}
```

```tsx
// Archivo: apps/web/src/features/books/form/book-form.tsx (resumen)
const dirty = hasUnsavedChanges(isDirty, noIsbn, initialNoIsbn);
const allowNavigationRef = useRef(false); // se abre solo durante la salida tras guardar
const blocker = useUnsavedChanges(() => dirty && !allowNavigationRef.current);

// Al guardar: reset() marca el formulario limpio y el ref evita que el blocker aún viejo
// vea `dirty` durante el navigate síncrono.
reset();
allowNavigationRef.current = true;
try { onSaved?.(outcome.book); } finally { allowNavigationRef.current = false; }
```

```tsx
// Archivo: apps/web/src/components/layout/app-shell.tsx
// Si la pantalla aún muestra esqueletos, no hay h1: se espera al primer título.
if (!focusTarget()) {
  observer = new MutationObserver(() => {
    if (focusTarget()) observer?.disconnect();
  });
  observer.observe(main, { childList: true, subtree: true });
}
```

```css
/* Archivo: apps/web/src/styles/global.css */
/* El título de ruta recibe foco por script; no es interactivo y no necesita anillo. */
h1[tabindex='-1']:focus,
h1[tabindex='-1']:focus-visible {
  outline: none;
}
```

```css
/* Archivo: apps/web/src/styles/tokens.css */
/* Los componentes usan var(--duration-*), así que bajar los tokens gana sin !important. */
@media (prefers-reduced-motion: reduce) {
  :root {
    --duration-fast: 0.01ms;
    --duration-base: 0.01ms;
  }
}
```

> 💡 **Nota para aprendices:** un `ref` cambia al instante; el estado de React cambia en el
> siguiente render. Por eso el «permiso para salir» va en un ref y no en un `useState`.
> ⚠️ **Errores comunes:** `useBlocker` con `MemoryRouter` lanza; en tests hay que usar
> `createMemoryRouter`. Un `* { transition-duration: 0.01ms }` pierde contra las clases de los CSS
> Modules.

**Verificación:** los 20 tests de `form-page.test.tsx` incluyen guardia, salida y `beforeunload`;
`router.test.tsx` comprueba el foco de ficha y edición; con Chrome DevTools se comprobó el anillo
`none` en el `h1`, el foco tras cargar y `transition-duration: 1e-05s` con movimiento reducido.
**Fundamentos:** [foco, orden de efectos y especificidad](./04_CONCEPTOS.md#foco-y-orden-de-efectos).

---

## Paso 11: mapear el JSON mal formado a 400 (spec 005)

**Qué problema resuelve:** una petición con JSON roto devolvía `500`, culpando al servidor de un
error del cliente.

**Por qué así y no de otra forma:** `express.json()` lanza un `SyntaxError` con
`type: 'entity.parse.failed'` y estado 400 antes de llegar a Zod. Se traduce en el handler global,
que ya centraliza todos los errores. Alternativa descartada: un middleware por ruta, que repetiría
la misma comprobación.

**Resultado esperado:** `400 { error: { code: 'invalid_json', message } }`, sin el mensaje del
parser.

### Código

```ts
// Archivo: apps/api/src/shared/errors.ts
function isJsonParseError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { type?: unknown };
  return candidate.type === 'entity.parse.failed' && httpStatusOf(error) === 400;
}

// Dentro de toErrorResponse, antes del 413:
if (isJsonParseError(error)) {
  return {
    statusCode: 400,
    body: {
      error: {
        code: 'invalid_json',
        message: 'El cuerpo de la petición no es un JSON válido',
      },
    },
  };
}
```

```ts
// Archivo: apps/api/src/docs/openapi.ts
const invalidJsonExample = {
  error: {
    code: 'invalid_json',
    message: 'El cuerpo de la petición no es un JSON válido',
  },
};
// Se añade como `invalidJson` en los `400` de POST /api/books, PATCH /api/books/{id}
// y POST /api/isbn/validate.
```

> 💡 **Nota para aprendices:** los middlewares también fallan; el handler global debe reconocer sus
> errores esperados. El `type` del parser es un detalle de implementación, por eso se fija con un
> test.

**Verificación:** `pnpm --filter @bookvault/api test` (144 tests) y `curl` contra la API local
devuelven 400 con `invalid_json`; `/openapi.json` incluye el ejemplo.
**Fundamentos:** [errores esperados y fallback](./04_CONCEPTOS.md#errores-esperados-vs-fallback).
