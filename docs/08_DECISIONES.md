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

## D-012 — La guardia de cambios vive en `BookForm`

**Fecha:** 01/12/2026
**Contexto:** la confirmación de salida necesita saber si hay cambios, incluido el interruptor
`noIsbn`, que vive fuera de react-hook-form; la navegación final la decide `FormPage`.
**Decisión:** `BookForm` usa `useUnsavedChanges` y muestra la confirmación; al guardar devuelve el
libro, hace `reset()` y avisa a la página para navegar después. Un ref permite la salida.
**Descartadas:** guardia en `FormPage` con un callback de suciedad (más cableado y estado
duplicado); navegar antes de limpiar (el blocker aún ve el render anterior).
**Consecuencias:** la escritura sigue en la página; el formulario es dueño de su estado de salida.

## D-013 — Esperar al título con `MutationObserver`

**Fecha:** 01/12/2026
**Contexto:** ficha y edición pintan su `h1` después de la carga; el efecto del shell corría antes.
**Decisión:** el shell intenta enfocar y, si no hay objetivo, observa el DOM hasta que aparece.
**Descartadas:** `setTimeout` con reintentos (frágil y puede robar el foco); `h1` de esqueleto
(anuncia «Cargando» como título).
**Consecuencias:** el foco llega cuando el contenido real está listo y el observer se desconecta.

## D-014 — Objetivos táctiles de 40 px y anillo solo en controles

**Fecha:** 01/12/2026
**Contexto:** `DESIGN.md` definía ghost de 32 px, pero el requisito de accesibilidad pide 40 × 40;
el `h1` enfocado por script mostraba un anillo inútil.
**Decisión:** subir `--ghost-height` a 40 px y actualizar `DESIGN.md`; suprimir el anillo solo en
`h1[tabindex='-1']`.
**Descartadas:** dejar 32 px con un pseudo-elemento invisible (más frágil y difícil de medir);
`outline: none` global (rompe el foco visible de los controles).
**Consecuencias:** cambia el alto visual del ghost; el resto de controles conserva el anillo.

## D-015 — Movimiento reducido mediante tokens

**Fecha:** 01/12/2026
**Contexto:** la regla universal de `global.css` perdía contra las clases de los CSS Modules.
**Decisión:** redefinir `--duration-fast` y `--duration-base` a 0.01 ms en el media query.
**Descartadas:** `!important` (prohibido por AGENTS); repetir el media query en cada módulo (ruido
y olvidos).
**Consecuencias:** las transiciones se apagan sin tocar la especificidad; las animaciones siguen
cubiertas por la regla global de seguridad.

## D-016 — `invalid_json` como código de error propio

**Fecha:** 01/12/2026
**Contexto:** el parser de Express rechaza el JSON mal formado antes de Zod y el handler global lo
convertía en `500 internal_error`.
**Decisión:** detectar `type: 'entity.parse.failed'` con estado 400 y devolver `400 invalid_json`
con un mensaje genérico; documentarlo en OpenAPI en las tres rutas con cuerpo.
**Descartadas:** reutilizar `validation_error` (mezcla sintaxis con contrato); devolver el mensaje
del parser (filtra posición y detalles internos); mapear cualquier 400 a `invalid_json` (demasiado
amplio).
**Consecuencias:** nuevo código de error estable; si `body-parser` cambia su `type`, el test lo
detectará.

## D-017 — Descubrimiento: mezclar fuentes y alta directa

**Fecha:** 01/12/2026
**Contexto:** el alta manual exige conocer el ISBN o escribir todos los datos; el mantenedor quiere
buscar por título, autoría o ISBN y añadir resultados sin formulario intermedio.
**Decisión:** spec 006 con `GET /api/discovery/search`; para título/autoría se consultan Open
Library y Google Books y se mezclan por turnos; para ISBN se mantiene la caché `isbnLookups` y la
cadena OL→GB. El alta usa `POST /api/books`; sin ISBN exige motivo. Sin caché de texto ni
colecciones nuevas. `lookup` devuelve `degraded` y los resultados parciales no se cachean.
**Descartadas:** una sola fuente (menos cobertura); endpoint de importación (duplica reglas);
formulario precargado (más pasos); caché de búsquedas (infraestructura no necesaria).
**Consecuencias:** dos llamadas externas por búsqueda de texto; el usuario ve el estado real que
calcula el servidor. El modo ISBN puede devolver `degraded` si una fuente cae.
