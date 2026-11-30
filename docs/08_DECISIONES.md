# 08 — Decisiones (ADR)

Cada entrada: contexto · decisión · alternativas descartadas · consecuencias.

## D-001 — pnpm 10 fijado en `packageManager`

**Fecha:** 30/11/2026
**Contexto:** el equipo tiene pnpm 12.4.2 instalado; `AGENTS.md` exige pnpm 10.
**Decisión:** fijar `"packageManager": "pnpm@10.34.9"`.
**Descartadas:** usar la 12 instalada (rompe la norma); no fijar versión (instalaciones divergentes).
**Consecuencias:** pnpm cambia de versión al entrar en el proyecto; hay que recordarlo al depurar.

## D-002 — Zod 3, no Zod 4

**Fecha:** 30/11/2026
**Contexto:** Zod 4 es estable, pero `zod-to-openapi` se apoya en Zod 3.
**Decisión:** `zod ^3.24`.
**Descartadas:** Zod 4 (riesgo de incompatibilidad con OpenAPI).
**Consecuencias:** migrar a Zod 4 será una tarea propia cuando la librería lo soporte.

## D-003 — Sin `apps/web` hasta la spec de interfaz

**Fecha:** 30/11/2026
**Contexto:** la spec 001 excluye la UI.
**Decisión:** crear el paquete web cuando exista su spec.
**Descartadas:** crear Vite vacío ahora (ruido y falsa sensación de avance).
**Consecuencias:** `pnpm build` solo compila shared y api por ahora.

## D-004 — `checkDb` inyectado

**Fecha:** 30/11/2026
**Contexto:** probar 200 y 503 sin esperar a Mongo.
**Decisión:** `createApp({ checkDb })` recibe la comprobación.
**Descartadas:** conectar Mongo en todos los tests (lento y frágil).
**Consecuencias:** los tests de salud corren en milisegundos; la integración real se prueba aparte.

## D-005 — Mongo en Docker con volumen, solo en localhost

**Fecha:** 30/11/2026
**Contexto:** base reproducible sin instalar Mongo ni usar la nube.
**Decisión:** `docker-compose.yml` con `mongo:7`, volumen nombrado y puerto en `127.0.0.1`.
**Descartadas:** Mongo nativo; Atlas local (requiere registro).
**Consecuencias:** un solo punto de fallo local; los backups se deciden en la spec de despliegue.

## D-006 — CORS con callback

**Fecha:** 30/11/2026
**Contexto:** un test demostró que una cadena fija emite la cabecera a cualquier origen.
**Decisión:** comparar el origen y devolver `false` si no coincide.
**Descartadas:** cadena fija (cabecera siempre).
**Consecuencias:** se puede verificar en tests; el navegador no es la única defensa.

## D-007 — Documento OpenAPI tipado como `object`

**Fecha:** 30/11/2026
**Contexto:** TS2742 por un tipo de `openapi3-ts`.
**Decisión:** anotar el retorno como `object` y validar el contenido con tests.
**Descartadas:** añadir `openapi3-ts` solo por el tipo.
**Consecuencias:** menor seguridad de tipos en ese punto; compensada por tests de contrato.

## D-008 — Coexistencia SDD + documentación PBL

**Fecha:** 30/11/2026
**Contexto:** el proyecto ya usa SDD (`constitution.md`, `specs/`) y se activa el chronicler.
**Decisión:** mantener SDD como gobernanza y añadir `docs/00…09` para el proceso de aprendizaje;
`docs/SPEC.md` resume y enlaza a `specs/001-base/spec.md`, no lo duplica.
**Descartadas:** sustituir SDD (se perdería la trazabilidad de requisitos); duplicar la spec.
**Consecuencias:** dos capas de documentación con propósitos distintos; hay que mantener los
enlaces.

## D-009 — Tests junto al código; `tests/` para e2e

**Fecha:** 30/11/2026
**Contexto:** dónde colocar los tests en un monorepo.
**Decisión:** `*.test.ts` junto al archivo probado; `tests/` de la raíz se reserva para e2e.
**Descartadas:** una carpeta `tests/` espejo (rutas largas y olvidos).
**Consecuencias:** al mover un archivo, su test se mueve con él.

## D-010 — Git aparcado hasta que haya código

**Fecha:** 30/11/2026
**Contexto:** no hay repositorio y el mantenedor decide cuándo empieza el historial.
**Decisión:** no inicializar Git ni tocar índices; las normas de `AGENTS.md` aplican desde el
primer commit.
**Descartadas:** iniciar repo ahora (historial de andamiaje sin valor acordado).
**Consecuencias:** no hay `git diff` para revisar; el estado se sigue por `tasks.md` y `MEMORY.md`.

## D-011 — Mongo del proyecto en 27018

**Fecha:** 30/11/2026
**Contexto:** el servicio de Windows `MongoDB 9.0` está en arranque automático y ocupa 27017;
volvió a ocuparlo tras reiniciar y `docker compose up` no podía publicar el puerto.
**Decisión:** publicar el contenedor en `127.0.0.1:27018` y usar
`MONGODB_URI=mongodb://localhost:27018/bookvault`.
**Descartadas:** desactivar el servicio del sistema (puede usarse para otros proyectos);
matar el proceso en cada arranque (no sobrevive a un reinicio).
**Consecuencias:** conviene no copiar el 27017 de otros proyectos; los comandos y `.env.example`
ya apuntan a 27018.
