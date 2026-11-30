# BookVault

Biblioteca personal de libros: alta, consulta, edición y borrado, con validación de cada libro
contra registros ISBN (Open Library y Google Books). Un solo usuario, sin cuentas.

**Estado:** base técnica implementada (spec `001-base`) y módulo ISBN en curso (spec `002-isbn`,
T1–T8: normalización, checksum, proveedores, caché, service y endpoint
`POST /api/isbn/validate`). El catálogo y la interfaz llegan en las siguientes specs.

## Stack

Node.js 24 · TypeScript estricto · pnpm 10 · Express 5 · Mongoose 8 · Zod · pino · OpenAPI 3.1 ·
Vitest · Supertest · Docker (MongoDB 7).

## Requisitos

- Node.js 24 LTS y pnpm 10 (`corepack enable` si aún no está).
- Docker Desktop para MongoDB en local.

## Puesta en marcha

```bash
corepack enable
pnpm install
docker compose up -d
cp apps/api/.env.example apps/api/.env   # PowerShell: Copy-Item apps/api/.env.example apps/api/.env
pnpm build
node --env-file=apps/api/.env apps/api/dist/main.js
```

- API: http://localhost:4000 · salud: http://localhost:4000/health
- Documentación: http://localhost:4000/docs (solo en desarrollo y test)
- MongoDB del proyecto: `mongodb://localhost:27018` (el 27017 lo usa el servicio de Windows)

## Comandos

```bash
pnpm test            # tests de todos los paquetes (134 en verde)
pnpm check           # typecheck + lint
pnpm build           # compila shared y api
pnpm format          # Prettier
pnpm --filter @bookvault/api dev   # desarrollo con recarga
```

## API

- `GET /health`: estado de la API y de MongoDB.
- `POST /api/isbn/validate`: valida un ISBN contra Open Library y Google Books; devuelve
  `verified`, `mismatch`, `no_isbn`, `not_found` (404) o error (`400`, `429`, `503`).
- `GET /docs` y `GET /openapi.json`: documentación interactiva (solo en desarrollo y test).

## Estructura

```
apps/api/          # API Express (salud, configuración, módulo ISBN)
packages/shared/   # contratos Zod, constantes y lógica pura de ISBN
specs/             # specs, planes y tareas (SDD)
docs/              # documentación del proceso (PBL)
docs/constitution.md
```

## Documentación

- Proceso y aprendizaje: [`docs/README.md`](docs/README.md)
- Relevo de sesión: [`docs/HANDOFF.md`](docs/HANDOFF.md)
- Contrato del proyecto: [`docs/SPEC.md`](docs/SPEC.md)
- Gobernanza: [`docs/constitution.md`](docs/constitution.md) y [`AGENTS.md`](AGENTS.md)
- Diseño visual: [`DESIGN.md`](DESIGN.md)

## Seguridad

- Las variables reales viven en `apps/api/.env`, que está ignorado por git. Se versiona
  `apps/api/.env.example` sin secretos.
- `opencode.json` es configuración local (puede contener claves de MCP) y también está ignorado.
  Usa [`opencode.example.json`](opencode.example.json) como plantilla.
- Nunca se commitean `.env`, claves, tokens, certificados ni cadenas de conexión reales.

## Publicar en GitHub

La guía con los comandos para crear el repositorio en la cuenta `cark666` está en
[`docs/PUBLICAR_EN_GITHUB.md`](docs/PUBLICAR_EN_GITHUB.md).

> Los commits los hace el mantenedor.
