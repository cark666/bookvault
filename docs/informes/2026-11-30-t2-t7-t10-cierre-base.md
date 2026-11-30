# Informe — Mongo en Docker, arranque real y cierre de la base

**Fecha:** 30/11/2026 · **Spec:** `001-base` · **Tareas:** T2, T7 y T10

## 1. Qué problema resolvía la tarea

Faltaba la infraestructura de datos y el arranque real: el contenedor no podía publicar su
puerto, la API no tenía `main.ts` y no se había verificado nada contra una base real.
Sin esto, la spec 001 no podía considerarse terminada.

## 2. Archivos tocados y para qué sirve cada uno

| Archivo | Para qué |
| --- | --- |
| `docker-compose.yml` | publica Mongo en `127.0.0.1:27018` (27017 lo usa el servicio de Windows) |
| `apps/api/.env.example` | `MONGODB_URI` apunta a 27018 |
| `apps/api/src/main.ts` | arranque *fail-fast*, escucha y cierre ordenado |
| `apps/api/src/shared/db.integration.test.ts` | prueba real contra `mongodb-memory-server` |
| `README.md` | puesta en marcha desde cero |
| `AGENTS.md` | comando de Docker actualizado al puerto nuevo |

## 3. Qué se hizo paso a paso y en orden

1. Detectar que el 27017 lo ocupa el servicio `MongoDB` 9.0 (arranque automático).
2. Cambiar el contenedor a 27018 y actualizar `.env.example`, AGENTS y documentación.
3. `docker compose up -d` y esperar `healthy`.
4. Insertar un documento temporal, reiniciar el contenedor y comprobar que persiste.
5. Eliminar la colección temporal.
6. Escribir `main.ts` con cierre ordenado y conectar `checkDb` real.
7. Añadir la integración con `mongodb-memory-server`.
8. Compilar, arrancar con `node --env-file` y comprobar `/health`, `/openapi.json` y `/docs/`.
9. Pasar `pnpm test`, `pnpm check` y `pnpm build`; cerrar la spec.

## 4. Conceptos técnicos que aparecieron

- **Servicio frente a proceso**: un servicio de Windows se reinicia solo; matar el proceso no basta.
- **Publicación de puertos**: `host:contenedor`; si el host está ocupado, Docker falla al arrancar.
- **Persistencia con volúmenes**: el contenedor se recrea, el volumen sigue.
- **Cierre ordenado**: dejar de aceptar peticiones, cerrar conexión y salir con código 0.
- **`--env-file`**: Node 24 carga variables sin dependencias extra.

## 5. Comparación mental con Python

- `mongodb-memory-server` ≈ `mongomock` o un fixture de `pytest` que levanta una base efímera.
- `process.on('SIGTERM')` ≈ manejadores de señales en un servicio de Python.
- `--env-file` ≈ `python-dotenv` al arrancar.

## 6. Cómo verificar que funciona

```bash
docker compose up -d
node --env-file=apps/api/.env apps/api/dist/main.js
curl http://localhost:4000/health     # {"status":"ok","db":"up"}
pnpm test                              # 32 tests
pnpm check
```

Persistencia: `docker compose restart mongo` y volver a consultar los datos.

## 7. Qué queda pendiente y por qué

- **Spec 002 (ISBN)**: checksum, normalización, proveedores y caché.
- **CRUD de libros** y su OpenAPI.
- **Interfaz** y e2e con Playwright.
- **Despliegue en Hetzner**: Caddy, `trust proxy`, backups y HTTPS.
