# 02 — Arquitectura

## Forma del repositorio

```
BookVault/
├── apps/
│   └── api/                  # servidor Express 5
│       ├── src/
│       │   ├── app.ts        # createApp(): app sin listen, testeable
│       │   ├── main.ts       # arranque real
│       │   ├── config/env.ts # entorno validado con Zod
│       │   ├── docs/openapi.ts
│       │   ├── modules/health/
│       │   ├── modules/isbn/          # normalización, proveedores, caché y validación
│       │   ├── modules/isbn/providers/ # Open Library y Google Books
│       │   ├── modules/books/          # CRUD, búsqueda y validación del catálogo
│       │   └── shared/       # db, errores, logger y validación Zod
│       └── .env.example
├── packages/
│   └── shared/               # contratos Zod y lógica pura compartida
│       └── src/              # isbn/, books/, constants/ y schemas/
├── specs/                    # 001-base, 002-isbn y 003-books
├── docs/                     # esta documentación
├── docker-compose.yml        # Mongo 7 + volumen
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

`apps/web` llegará con la spec de interfaz; no se crea vacío.

## Capas y dirección de dependencias

```
routes → controller → service → repository → model
```

- **routes**: declara la URL y une middleware.
- **controller**: traduce HTTP a llamadas; sin reglas de negocio.
- **service**: reglas; no conoce Mongoose.
- **repository**: único que habla con la base de datos.
- **model**: esquema de Mongo.

En la base solo existen `routes`, `controller` y `service` de salud; el `repository` aparecerá
con los libros.

## Flujo de un contrato

1. `packages/shared` define el esquema Zod (fuente de verdad).
2. OpenAPI se genera desde ese esquema.
3. La API valida con él.
4. El frontend valida con el mismo esquema.

Cambiar un contrato implica tocar en ese orden. Saltarse el paso 1 duplica reglas.

## Decisiones estructurales vigentes

| Decisión | Motivo | Alternativa descartada |
| --- | --- | --- |
| `createApp({ checkDb })` | probar 200/503 sin Mongo real | conectar Mongo en tests |
| Un paquete `shared` con Zod | un solo contrato para API y web | tipos duplicados a mano |
| Mongo en Docker | reproducible y sin cuenta | Atlas local / Mongo nativo |
| Tests junto al código | el test viaja con lo que prueba | carpeta `tests/` para unitarios |
| `pnpm` workspaces | pedido; un lockfile | npm/yarn workspaces |

## Contrato visual

La especificación visual está en [`../DESIGN.md`](../DESIGN.md) y se resume así:
minimalismo monocromo light-only, Geist Sans/Mono, Lucide, portadas a color como único color,
home = biblioteca, barra superior de 64 px y halo radial solo detrás de la cabecera del home.
Aún no hay UI, así que no hay desviaciones que registrar.

## Estrategia de pruebas

| Nivel | Herramienta | Qué cubre hoy |
| --- | --- | --- |
| Unitario | Vitest | esquemas, entorno, `resolveHealth`, `ping` con timeout |
| Integración HTTP | Supertest | `/health` 200/503, CORS, límites, OpenAPI |
| Integración de datos | mongodb-memory-server | conexión y `ping` (T7) |
| E2E | Playwright | pendiente de la interfaz |

Sin dependencias de test fuera del stack aprobado.

## Seguridad de la base

- Entorno validado con Zod antes de arrancar; mensajes sin valores.
- `helmet`, CORS restringido por lista y rate limit global.
- Body limitado a 100 kb; errores traducidos sin detalles internos.
- Swagger desactivado fuera de desarrollo y test.
- Logs con `authorization` y `cookie` redactados.
