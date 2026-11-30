# Informe — T3: entorno y middleware de validación

**Fecha:** 30/11/2026 · **Spec:** `002-isbn` · **Tarea:** T3

## 1. Qué problema resolvía la tarea

El módulo ISBN necesitaba configuración para los proveedores y una frontera única para validar
los cuerpos de la API. Sin ella, cada endpoint repetiría `safeParse` y los errores podrían
filtrar valores del formulario o secretos.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `apps/api/src/config/env.ts` | valida timeout, User-Agent y clave opcional de Google Books |
| `apps/api/src/config/env.test.ts` | valores por defecto, personalizados, inválidos y secreto no filtrado |
| `apps/api/src/shared/validate.ts` | middleware `validateBody` con Zod |
| `apps/api/src/shared/validate.test.ts` | cuerpo válido, 400 con detalles y secreto no expuesto |
| `apps/api/.env.example` | documenta las variables nuevas sin secretos |
| `docs/01_SETUP.md` y `docs/07_COMANDOS_Y_MANUAL.md` | tablas de entorno actualizadas |

## 3. Qué se hizo paso a paso y en orden

1. Añadir a los tests de entorno los valores esperados y los casos inválidos.
2. Escribir los tests del middleware con un endpoint temporal de Express y Supertest.
3. Ejecutar `pnpm --filter @bookvault/api test` y confirmar el rojo: variable y middleware
   inexistentes.
4. Implementar los esquemas de `PROVIDER_TIMEOUT_MS`, `OPEN_LIBRARY_UA` y
   `GOOGLE_BOOKS_API_KEY`.
5. Implementar `validateBody`: `safeParse`, `AppError('validation_error', 400)` y detalles con
   `path` y `message`.
6. Actualizar `.env.example` y la documentación de entorno.
7. Pasar tests, typecheck, lint y build.

## 4. Conceptos técnicos que aparecieron

- **Variable de entorno**: configuración externa al código; se valida al arrancar para fallar
  pronto y no en la primera petición.
- **Timeout por proveedor**: límite de espera; 3000 ms por defecto y rango 100–30000.
- **User-Agent**: cabecera que identifica la aplicación ante Open Library.
- **Secreto opcional**: la clave de Google Books puede faltar; una cadena vacía se trata como
  ausente, no como clave válida.
- **Middleware**: pieza que valida antes del controller; si falla, llama a `next(error)` y el
  handler global responde.
- **Detalles seguros**: se devuelven `path` y `message`, nunca el valor recibido.

## 5. Comparación mental con Python

- `parseEnv` es como `pydantic-settings`: valida el entorno al arrancar y falla con un mensaje.
- `validateBody` se parece a un decorador de FastAPI que valida el modelo antes de entrar en la
  función.
- `AppError` equivale a lanzar una excepción con código HTTP y un manejador global que la
  convierte en JSON.

## 6. Cómo verificar que funciona

```bash
pnpm --filter @bookvault/api test
pnpm --filter @bookvault/api typecheck
pnpm --filter @bookvault/api lint
pnpm --filter @bookvault/api build
```

Resultado esperado: 32 tests de API en verde y 86 en el monorepo. Pruebas concretas:

- `parseEnv({ MONGODB_URI: '...' })` aplica `PROVIDER_TIMEOUT_MS: 3000`.
- `PROVIDER_TIMEOUT_MS: 'abc'` falla nombrando la variable.
- `GOOGLE_BOOKS_API_KEY: ''` se convierte en `undefined`.
- Un cuerpo sin ISBN ni motivo devuelve `400 validation_error`.
- Un valor secreto del cuerpo no aparece en `response.body`.

## 7. Qué queda pendiente y por qué

- **T4**: interfaz común de proveedor, `fetch` con timeout/`redirect: 'error'` y Open Library.
- **T5–T10**: Google Books, caché, service, endpoint, OpenAPI y validación final.
- La clave de Google Books aún no se usa; se conectará en T5.
