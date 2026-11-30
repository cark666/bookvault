# 01 — Setup del entorno desde cero

Objetivo: pasar de un ordenador sin nada a poder ejecutar `pnpm test` con 32 tests en verde.

## Requisitos y versiones usadas

| Herramienta | Versión de referencia | Para qué |
| --- | --- | --- |
| Node.js | 24.x (LTS) | ejecutar JavaScript/TypeScript del servidor |
| pnpm | 10.34.9 (fijada en `package.json`) | instalar dependencias del monorepo |
| Docker Desktop | 29.x | MongoDB local en contenedor |
| Git | opcional | no hay repositorio todavía (decisión del mantenedor) |

Comprobar versiones:

```bash
node -v      # v24.22.3 en la sesión original
pnpm -v      # muestra la versión; el proyecto fuerza 10.34.9
docker --version
```

> 💡 **Nota:** si tienes pnpm 12 instalado, no pasa nada: al entrar en el proyecto, pnpm lee
> `packageManager: "pnpm@10.34.9"` y usa esa versión automáticamente. Eso se llama
> *package manager pinning* (fijar el gestor).

## Paso 1 — Activar pnpm

Si pnpm no existe:

```bash
corepack enable
```

`corepack` (incluido en Node) descarga la versión de pnpm que declare el proyecto.

## Paso 2 — Instalar dependencias

Desde la raíz:

```bash
pnpm install
```

Qué ocurre por dentro:
1. Lee `pnpm-workspace.yaml` y descubre `apps/*` y `packages/*`.
2. Resuelve las versiones y escribe `pnpm-lock.yaml`.
3. Enlaza los paquetes internos (`@bookvault/shared` dentro de `@bookvault/api`).

**Verificación:** aparece `Done in … using pnpm v10.34.9` y existe `pnpm-lock.yaml`.

## Paso 3 — Comprobar que todo está sano

```bash
pnpm test     # 32 tests
pnpm check    # typecheck + lint de todos los paquetes + raíz
pnpm format:check
```

**Resultado esperado:** todo termina en 0.

## Paso 4 — MongoDB local (T2)

```bash
docker compose up -d
docker compose ps
```

El contenedor se llama `bookvault-mongo` y escucha en `127.0.0.1:27018`. Su healthcheck usa
`mongosh` para comprobar que responde.

**Verificación:**

```bash
docker inspect -f "{{.State.Health.Status}}" bookvault-mongo
# healthy
```

> ⚠️ **Error común:** `error getting credentials ... docker-credential-desktop not found`.
> Significa que el `PATH` de esa terminal no incluye la carpeta de Docker. Solución en
> `05_ERRORES_Y_SOLUCIONES.md` (#5).

## Paso 5 — Variables de entorno de la API

```bash
cp apps/api/.env.example apps/api/.env
```

Contenido de `.env.example`:

```ini
PORT=4000
MONGODB_URI=mongodb://localhost:27018/bookvault
CORS_ORIGIN=http://localhost:5173
NODE_ENV=development
LOG_LEVEL=debug
PROVIDER_TIMEOUT_MS=3000
OPEN_LIBRARY_UA=BookVault/0.1 (dev)
GOOGLE_BOOKS_API_KEY=
```

> 🔐 **Seguridad:** `.env` está ignorado por Git; `.env.example` sí se versiona y nunca contiene
> secretos reales.

## Qué NO hace falta instalar

- TypeScript, ESLint, Prettier, Vitest y Supertest vienen como dependencias del proyecto.
- No se instala MongoDB nativo: va en Docker.
- No hay base de datos en la nube todavía.

## Verificación final de la fase

```bash
pnpm test && pnpm check
```

Con eso tienes el mismo punto de partida que esta sesión.
