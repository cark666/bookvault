# MEMORY.md — BookVault

Memoria entre sesiones (~50 líneas): estado, decisiones y errores a evitar.

## Estado actual

- v0.10: specs 001 (base), 002 (ISBN) y 003 (catálogo) **implementadas**; spec **004 (frontend)
  en curso con T1–T6 hechas**. 379 tests (97 shared + 141 web + 141 api).
- API completa en `/api/books` (alta, listado, ficha, PATCH y borrado) y `/api/isbn/validate`, con
  OpenAPI y contrato estable en `packages/shared`.
- Web: shell y rutas, `http.ts` como única salida de red, `ApiError` traducido, listado completo
  (búsqueda, filtros, orden, URL, paginación y borrado), ficha con los cuatro estados de validación
  y formulario de alta/edición con campos, preload, errores junto al campo y foco en el primero.
  El guardado (POST/PATCH), los errores de escritura y la comprobación de ISBN llegan en T7/T8.
  Próxima tarea: T7 (comprobación de ISBN, diferencias y candidatos).
- Deuda de seguridad: `pnpm audit` marca 9 vulnerabilidades por rutas (2 críticas, 1 alta, 6
  moderadas) en `zod`, `tinypool` y `vitest`/`@vitest/mocker`; web comparte la de vitest.
- Gobernanza: constitución de 6 principios, proceso SDD en `AGENTS.md`, plantillas e índice en
  `specs/README.md`; comando `/feature` en `.opencode/commands/feature.md`.
- Entorno local: Mongo en Docker sobre **27018**; el script `dev` de la API **no carga**
  `apps/api/.env` (hay que exportar las variables). Chrome DevTools MCP no está disponible en la
  sesión del agente.

## Decisiones (y por qué)

- MongoDB + Express + React + TypeScript; sin login ni `ownerId` (una única biblioteca).
- ISBN contra Open Library (principal) y Google Books (respaldo); caché `isbnLookups` 30 días con
  single-flight y checksum local obligatorio.
- Spec 003: PATCH parcial (`null` vacía); orden por alta descendente; búsqueda por
  título/autoría/ISBN; borrado permanente; rate limit global 100/min.
- Unicidad de `isbn13` con índice único parcial `$type: 'string'`; al quitar el ISBN se usa
  `$unset` y nunca se guarda `null`. Búsqueda por `searchText` normalizado y `$regex` escapado.
- Spec 004: comprobación de ISBN con botón explícito; `mismatch` se resuelve por bloques;
  candidatos de `not_found` rellenan solo campos vacíos; PATCH de solo cambios; sin store global.
- T4: la URL es la fuente de verdad del listado; las acciones del usuario usan `push` y la
  normalización (parámetros inválidos o página fuera de rango) usa `replace`. El orden no cuenta
  como filtro para distinguir vacío de sin resultados. El borrado invalida el listado, anuncia el
  resultado y retrocede de página si era el último libro.
- T5: el aviso de «Libro eliminado» viaja al listado en `location.state.flash` y se consume con
  `replace` para que no reaparezca al recargar. `ConfirmInline` da confirmación con foco y Escape
  sin modal; `useBook(null)` no hace petición con ids inválidos.
- T6: el interruptor `noIsbn` vive fuera de RHF y los motivos dentro; el resolver normaliza el
  `null` que RHF pone en radios sin selección. La autoría se gestiona con `setValue` porque
  `useFieldArray` no tipa arrays de primitivas. Los mensajes por defecto de Zod se traducen en la
  UI (`lib/validation-message.ts`) sin tocar shared.
- Frontend con el stack aprobado y validación con los esquemas compartidos; sin cambios en shared,
  API, OpenAPI ni Mongo. El navegador solo habla con `VITE_API_URL`.
- Diseño tipo ElevenLabs: monocromo light-only, Geist self-hosted, Lucide y portadas a color.
- SDD con puerta por fase; commits y push del mantenedor; el agente solo lee git.

## Aprendizajes y errores a evitar

- Consultar Context7 antes de estrenar una API: `extendZodWithOpenApi`, `req.query` de Express 5 y
  el modo librería de React Router 7 (`createBrowserRouter` + `RouterProvider`).
- `RouterProvider` se importa de `react-router`, no de `react-router/dom`: en Vitest ambas entradas
  resuelven a módulos distintos y el contexto del router se pierde.
- jsdom no implementa `scrollTo` y su `AbortSignal` no vale para el `Request` de Node; `vitest.setup`
  stubea ambos para que la navegación del router de datos funcione en los tests.
- `@bookvault/shared` se publica desde `dist`; el web compila shared antes de `dev`, `test`,
  `typecheck` y `build`, o falla en un clon limpio.
- Hay dos enlaces «Añadir libro» (shell y cabecera del home); en tests se resuelven con
  `getAllByRole` o `within`, y los textos de estado también aparecen en los `<select>`.
- `@testing-library/jest-dom` 8 exige Vitest 5; con Vitest 3 se usa la rama 6.10.
- Tras añadir un paquete nuevo, pnpm 10 en CI exige `pnpm install --no-frozen-lockfile`; nunca
  `npm` ni `yarn`.
- `bookCreateRequestSchema` es `.strict()` y exige título para comprobar ISBN; el interruptor
  `noIsbn` del formulario vive fuera de los valores y se usa `zodResolver` con el esquema
  compartido, sin crear un esquema paralelo.
- `jscmd=data` de Open Library no trae descripción; hay que pedir la edición para la sinopsis.
- Las entradas de caché anteriores a la 003 no tienen sinopsis: el campo es opcional y aparecerá al
  caducar (30 días) o al consultar un ISBN nuevo.
- Un junction colgante en `LocalAppData\Docker` rompe el instalador de Docker Desktop.

## Próximos pasos

1. Continuar la spec 004 por T7 (comprobación de ISBN, diferencias y candidatos) y seguir hasta T10.
2. Mantenimiento: actualizar `zod`, `zod-to-openapi` y `vitest` para cerrar el audit.
3. Pulido, e2e con Playwright y despliegue en Hetzner (spec propia).
