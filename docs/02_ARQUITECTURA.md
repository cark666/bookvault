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
│       │   ├── modules/discovery/      # búsqueda externa, mezcla y alta desde resultados
│       │   └── shared/       # db, errores, logger y validación Zod
│       └── .env.example
│   └── web/                  # SPA React 19 + Vite
│       └── src/
│           ├── components/   # shell y componentes de interfaz
│           ├── features/books/  # listado, ficha, formulario y hooks
│           ├── features/discovery/ # búsqueda en fuentes y alta directa
│           ├── lib/          # http, errores, formato, claves y guardia de cambios
│           └── styles/       # tokens.css y global.css
├── packages/
│   └── shared/               # contratos Zod y lógica pura compartida
│       └── src/              # isbn/, books/, discovery/, constants/ y schemas/
├── specs/                    # 001-base, 002-isbn, 003-books, 004-frontend, 005 y 006
├── docs/                     # esta documentación
├── docker-compose.yml        # Mongo 7 + volumen
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

`apps/web` consume `@bookvault/shared` compilado y solo habla con `VITE_API_URL`: ninguna petición
XHR/fetch sale del navegador hacia Open Library o Google Books. Las portadas se cargan como imágenes
`https` desde su CDN.

## Capas y dirección de dependencias

```
routes → controller → service → repository → model
```

- **routes**: declara la URL y une middleware.
- **controller**: traduce HTTP a llamadas; sin reglas de negocio.
- **service**: reglas; no conoce Mongoose.
- **repository**: único que habla con la base de datos.
- **model**: esquema de Mongo.

La API aplica esa dirección en `health`, `isbn` y `books`. En el frontend la dirección es
`routes → página → hook/consulta → api → http`, con el estado de servidor únicamente en TanStack
Query y el del formulario en react-hook-form.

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

La UI implementada respeta el contrato. Desviación registrada en T9: el botón ghost pasa de 32 a
40 px de alto para cumplir el objetivo táctil mínimo de 40 × 40; se actualizó `DESIGN.md` y el
token `--ghost-height`. El anillo de foco se suprime solo en el `h1` enfocado por script (no es
interactivo); los controles conservan el anillo de 2 px.

## Estrategia de pruebas

| Nivel | Herramienta | Qué cubre hoy |
| --- | --- | --- |
| Unitario API/shared | Vitest | esquemas, checksum, comparación, entorno, errores, caché |
| Integración HTTP | Supertest | `/health`, `/api/isbn`, `/api/books`, CORS, límites, OpenAPI |
| Integración de datos | mongodb-memory-server | repositorios de libros e ISBN |
| Componentes y páginas web | Vitest + Testing Library + jsdom | listado, ficha, formulario, guardia de salida, foco y estados |
| Verificación visual | Chrome DevTools | consola, red, responsive 375/768/1280 y foco |
| E2E | Playwright | pendiente para la spec de despliegue |

Sin dependencias de test fuera del stack aprobado. En T9: 441 tests (97 shared + 141 api + 203 web).

## Seguridad de la base

- Entorno validado con Zod antes de arrancar; mensajes sin valores.
- `helmet`, CORS restringido por lista y rate limit global.
- Body limitado a 100 kb; errores traducidos sin detalles internos.
- Swagger desactivado fuera de desarrollo y test.
- Logs con `authorization` y `cookie` redactados.
