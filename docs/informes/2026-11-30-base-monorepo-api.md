# Informe — Base del monorepo y API de salud

**Fecha:** 30/11/2026 · **Spec:** `001-base` · **Tareas:** T1, T3, T4, T5, T6, T8, T9

## 1. Qué problema resolvía la tarea

BookVault no tenía código. Antes de implementar libros e ISBN hacía falta una base que
arrancase, validase su configuración, comprobase la base de datos y tuviese contratos y tests
compartidos. Sin ella, cada funcionalidad posterior repetiría decisiones de arranque y testing.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `package.json` | paquete raíz: scripts y versiones de herramientas |
| `pnpm-workspace.yaml` | declara `apps/*` y `packages/*` |
| `tsconfig.base.json` | opciones estrictas comunes |
| `eslint.config.js` | reglas de calidad (sin `any`, imports de tipo) |
| `docker-compose.yml` | MongoDB 7 con volumen y healthcheck |
| `packages/shared/src/schemas/health.ts` | contrato de la respuesta de salud |
| `apps/api/src/config/env.ts` | validación del entorno al arrancar |
| `apps/api/src/shared/db.ts` | conexión y `ping` con timeout |
| `apps/api/src/shared/errors.ts` | `AppError` y traducción a respuesta HTTP |
| `apps/api/src/shared/logger.ts` | pino con redacción de tokens |
| `apps/api/src/modules/health/*` | ruta, controlador y lógica de salud |
| `apps/api/src/app.ts` | composición de la app con dependencias inyectadas |
| `apps/api/src/docs/openapi.ts` | documento OpenAPI 3.1 desde Zod |
| `apps/api/src/*.test.ts` | 26 tests de la API |

## 3. Qué se hizo paso a paso y en orden

1. Configurar la raíz y el workspace; instalar dependencias.
2. Definir el contrato de salud en `shared` con test previo.
3. Validar el entorno con Zod y tests de fallo sin filtrar valores.
4. Añadir conexión con timeout, logger redactado y errores propios.
5. Componer la app con `checkDb` inyectado y probar 200/503 con Supertest.
6. Generar OpenAPI y montar Swagger condicionado.
7. Añadir helmet, CORS con callback, rate limit y límite de body.

## 4. Conceptos técnicos que aparecieron

- **Monorepo/workspace**: varios paquetes, un lockfile.
- **Validación en ejecución** con Zod (los tipos de TypeScript no validan datos reales).
- **Inyección de dependencias** para testear sin infraestructura.
- **Middleware** en cadena y orden de ejecución.
- **TDD**: test rojo antes del módulo.
- **Promesas y timeout** con `Promise.race` y limpieza con `clearTimeout`.

Cada uno está explicado en `../04_CONCEPTOS.md`.

## 5. Comparación mental con Python

- pnpm workspaces ≈ un `pyproject.toml` por paquete con `uv`/poetry, pero con enlaces locales.
- Zod ≈ `pydantic`: valida en ejecución y da tipos.
- Vitest ≈ `pytest`; Supertest ≈ `httpx`/`TestClient` de FastAPI.
- Middleware de Express ≈ dependencias de FastAPI, ejecutadas en orden.

## 6. Cómo verificar que funciona

```bash
pnpm install
pnpm test        # 31 tests
pnpm check
```

API (cuando T7 esté hecho):

```bash
pnpm --filter @bookvault/api dev
curl http://localhost:4000/health
# {"status":"ok","db":"up"}
```

## 7. Qué queda pendiente y por qué

- **T2**: el contenedor `mongo:7` se está descargando; falta la prueba de persistencia.
- **T7**: `main.ts` necesita Mongo para la comprobación manual; la integración usará
  `mongodb-memory-server`.
- **T10**: cierre y verificación completa.
- **Despliegue**: va en spec aparte (Hetzner, backups, `trust proxy`).
