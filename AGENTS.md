# AGENTS.md — BookVault

Aplicación web para gestionar una biblioteca personal de libros: alta, consulta, edición y
borrado, con validación de cada libro contra registros ISBN (Open Library y Google Books).
Es de un solo usuario, sin cuentas, y su objetivo es que el catálogo sea fiable: cada libro
queda marcado como verificado, con discrepancia, no encontrado o sin ISBN.

## Stack y estructura

- Node.js 24 LTS, **TypeScript 5 en modo `strict`** (`strict`, `noUncheckedIndexedAccess`,
  `noImplicitOverride`, `noFallthroughCasesInSwitch`) y **pnpm 10 workspaces**.
- API: Express 5, Mongoose 8, Zod, pino, `helmet`, `cors`, `express-rate-limit`,
  **Swagger/OpenAPI 3.1** generado desde Zod.
- Frontend: React 19, Vite, React Router 7, TanStack Query 5, react-hook-form, CSS Modules.
- Base de datos: MongoDB (Docker en local, Atlas en producción).
- Fuentes externas: Open Library (principal, sin clave) y Google Books (respaldo).
- Tests: Vitest, Supertest, mongodb-memory-server, Testing Library, Playwright.
- Herramientas MCP: **Context7** (documentación de librerías), **Chrome DevTools**
  (verificación en navegador) y **MongoDB** (datos e índices).

```
AGENTS.md              # reglas permanentes del proyecto
MEMORY.md              # memoria entre sesiones
docs/
  constitution.md      # principios innegociables
  templates/           # plantillas de spec, plan y tasks
specs/
  001-nombre-spec/     # una carpeta por funcionalidad: spec, plan y tasks
pnpm-workspace.yaml    # packages: apps/*, packages/*
apps/api/src/
  main.ts              # arranca el servidor (listen)
  app.ts               # construye la app Express, sin listen: los tests lo importan
  config/env.ts        # entorno validado con Zod al arrancar
  docs/openapi.ts      # registro OpenAPI generado desde los esquemas Zod
  modules/books/       # CRUD: routes, controller, service, repository, model, schemas
  modules/isbn/        # normalización, checksum, caché, proveedores y puntuación
    providers/         # interfaz común + open-library + google-books
  shared/              # conexión Mongo, middleware de errores, utilidades
apps/web/src/
  features/books/      # páginas, componentes, hooks y books.api.ts
  lib/http.ts          # único punto de salida HTTP del frontend
  styles/tokens.css    # colores, espaciado y radios; los .module.css los consumen
packages/shared/src/
  schemas/             # contratos Zod de book, isbn y validation (fuente de verdad)
```

- Paquetes: `@bookvault/api`, `@bookvault/web` y `@bookvault/shared`.
- La aplicación gestiona una única biblioteca: no hay autenticación ni `ownerId`.
- `packages/shared` define los contratos entre API y frontend y es el origen de la
  documentación OpenAPI.

## Proceso (SDD)

El proyecto se construye con Spec-Driven Development: primero el proceso, después el código.

1. **Constitución** (`docs/constitution.md`): se escribe una vez por proyecto y solo cambia
   si el mantenedor lo decide.
2. **Spec** (`specs/NNN-nombre/spec.md`): el QUÉ y el POR QUÉ, sin stack, arquitectura ni
   nombres de archivos. Nace en `borrador`.
3. **Clarificación**: se resuelven las dudas abiertas con el mantenedor; la spec pasa a
   `aprobada` y lo que no esté en ella no se implementa.
4. **Plan** (`plan.md`): archivos, contratos, lógica pura, decisiones con su alternativa
   descartada y estrategia de tests.
5. **Tareas** (`tasks.md`): 20–30 min cada una, en orden de dependencia y con "Hecho cuando".
   Más de 10 tareas es señal de que la spec debe dividirse.
6. **Implementación**: una tarea cada vez; test en rojo, después el código, `pnpm test` y
   `pnpm check` en verde, marcar la tarea y parar.
7. **Validación**: `pnpm test`, `pnpm check`, build y verificación con MCP; la spec pasa a
   `implementada`.
8. **Mantenimiento**: todo cambio vuelve al paso 2 (spec primero), luego plan y tareas y, por
   último, el código.

- Sin aprobación explícita del mantenedor no se pasa de fase.
- Plantillas en `docs/templates/`; el índice de specs está en `specs/README.md`.
- Las pruebas viven junto al paquete; `tests/` en la raíz se reserva para e2e del monorepo
  cuando una spec lo pida.
- Al cerrar cada fase se actualiza `MEMORY.md`.

## Comandos

```bash
corepack enable                      # una sola vez, si pnpm no está instalado
pnpm install
docker compose up -d                 # MongoDB local en mongodb://localhost:27018
cp apps/api/.env.example apps/api/.env

pnpm --filter @bookvault/api dev     # API en http://localhost:4000 (docs en /docs)
pnpm --filter @bookvault/web dev     # SPA en http://localhost:5173

pnpm build                           # build de todos los paquetes
pnpm test                            # tests de todos los paquetes
pnpm check                           # typecheck + lint de todos los paquetes

pnpm --filter @bookvault/api test    # solo el paquete afectado
pnpm --filter @bookvault/api check
pnpm --filter @bookvault/web build

pnpm --filter @bookvault/api openapi:export
pnpm --filter @bookvault/web test:e2e
pnpm audit
```

- `check` = `typecheck` + `lint` en cada paquete y en la raíz
  (`"check": "pnpm -r --if-present typecheck && pnpm -r --if-present lint"`).
- Entorno de la API: `PORT`, `MONGODB_URI`, `CORS_ORIGIN`, `PROVIDER_TIMEOUT_MS`,
  `OPEN_LIBRARY_UA` y `GOOGLE_BOOKS_API_KEY` (opcional). El frontend solo usa `VITE_API_URL`.

## Documentación de la API (Swagger)

- OpenAPI 3.1 generado con `@asteasolutions/zod-to-openapi` a partir de los esquemas de
  `packages/shared`. No se escriben esquemas OpenAPI a mano.
- Swagger UI en `/docs` y especificación en `/openapi.json`, disponibles solo en `development`
  y `test`. En producción se desactivan y se publica el `openapi.json` generado en el build.
- Cada ruta se registra en `apps/api/src/docs/openapi.ts` con resumen, params, body, respuestas
  de éxito y errores posibles (`400`, `404`, `409`, `429`, `503`).
- Los endpoints de ISBN documentan `verified`, `mismatch`, `not_found`, `no_isbn` e
  `invalid_isbn`, y la diferencia entre `404` (no encontrado) y `503` (proveedor caído).
- Incluir ejemplos reales sin datos personales. Un cambio de contrato sin actualizar OpenAPI
  es un cambio incompleto.

## Convenciones

- Identificadores, archivos y ramas en inglés; textos de interfaz y comentarios en español.
- Archivos en `kebab-case`, componentes React en `PascalCase`, hooks con prefijo `use`.
- Formato con Prettier y reglas de ESLint.
- **TypeScript estricto sin excepciones**: prohibido `any` (usar `unknown` + Zod) y
  `@ts-ignore`/`@ts-expect-error` sin comentario justificativo.
- Dependencias en una sola dirección: `routes → controller → service → repository → model`.
  Controllers sin reglas de negocio, services sin Mongoose, solo los repositories tocan modelos.
  Referencia: `modules/books/books.service.ts`.
- Validar con Zod todo body, query y param, con los esquemas compartidos (middleware `validate`).
- Errores con `AppError(code, statusCode, message)`; el handler global responde
  `{ error: { code, message, details? } }`.
- Listados: `{ data, meta: { page, limit, total, totalPages } }`.
- Frontend: estado de servidor solo en TanStack Query, claves en `lib/queryKeys.ts`, todas las
  peticiones por `lib/http.ts`, formularios con react-hook-form y schemas compartidos.
- Estilos: CSS Modules y variables de `tokens.css`. Sin hex sueltos ni estilos en línea.
  La especificación visual está en `DESIGN.md` y los valores en `tokens.css`.
- Mensajes de commit en formato Conventional Commits; los escribe el mantenedor.

## Diseño de la interfaz

Referencia: ElevenLabs. Minimalismo funcional, monocromo y de alto contraste. La jerarquía se
construye con tipografía y espaciado; si un elemento no aporta información, se elimina.
La especificación detallada (escala, medidas y componentes) está en `DESIGN.md`. Ningún
componente usa hex, tamaños ni espaciados fuera de los tokens.

- **Solo light mode.** Sin tema oscuro, sin selector y sin `prefers-color-scheme`.
- Paleta: fondo `#FFFFFF`, superficie `#FAFAFA`, texto `#0F0F10`, secundario `#6B7280`,
  borde 1px `rgba(0, 0, 0, 0.08)`. Sin color de acento.
- Único recurso cromático de la interfaz: un halo radial gris muy difuminado detrás de la
  cabecera del home. En ninguna otra pantalla.
- Las portadas de los libros sí van a color: son el único color de la aplicación.
- Tipografía: Geist Sans self-hosted (`@fontsource-variable/geist`) para todo y Geist Mono
  solo para ISBN y cifras. Títulos 600 con tracking negativo (`-0.03em` en display, `-0.02em`
  en h1) y line-height 1.05–1.15. Cuerpo 15–16px con line-height 1.6 y `68ch` máximo.
  Sentence case siempre: sin mayúsculas sostenidas en etiquetas.
- Shell: barra superior de 64px con marca, navegación y botón primario "Añadir libro".
  La home es la biblioteca; no hay landing. La cabecera del home lleva título, subtítulo de
  una línea y el halo.
- Espaciado: secciones 96–128px (48–64px en móvil); filas de catálogo 56–64px y tablas
  40–48px. El aire es del layout, no de los datos.
- Bordes: 8px en botones e inputs, 14px en tarjetas, pill en badges. Sin sombras: la
  elevación se expresa con borde de 1px y cambio de superficie.
- Estados de validación en monocromo con icono Lucide (verificado, discrepancia, no
  encontrado, sin ISBN): se distinguen por icono y texto, nunca por color.
- Iconos: Lucide, trazo 1.5, 16/20px, siempre con texto o `aria-label`.
- Movimiento: 150–200ms `ease-out`, solo como respuesta a una acción; sin animaciones de
  entrada por sección. Respetar `prefers-reduced-motion`.
- Foco visible obligatorio: anillo de 2px con offset de 2px; nunca `outline: none` sin
  sustituto.
- Formularios: label visible, error en texto junto al campo, botones con verbo ("Guardar
  libro"). Estados de carga (skeleton plano, sin shimmer), vacío (invita a actuar) y error
  (qué pasó y cómo reintentar) en toda pantalla.
- Responsive a 375px y 1280px sin scroll horizontal; en móvil el Bento se apila en una
  columna con el mismo orden de lectura.
- Prohibido: sombras, degradados decorativos, glassmorphism, colores de acento, Tailwind,
  estilos en línea, hex sueltos y flechas "→" decorativas.

## Reglas de dominio / trampas conocidas

- **No existe una base mundial oficial y gratuita de ISBN.** La validación es de mejor esfuerzo
  contra Open Library y Google Books. Nunca marcar `verified` sin coincidencia real de registro
  ni prometer "ISBN oficial" en la interfaz.
- **El checksum es determinista y obligatorio.** ISBN-10 módulo 11, ISBN-13 módulo 10. Un ISBN
  con checksum inválido no se guarda.
- Normalizar antes de comparar o guardar: quitar guiones y espacios, convertir ISBN-10 a
  ISBN-13 y conservar ceros a la izquierda. `isbn13` es el identificador canónico.
- **Distinguir "no encontrado" de "proveedor caído".** Si ambas fuentes fallan por timeout o
  5xx, la respuesta es `503`, no `not_found`.
- `mismatch`, `not_found` y `no_isbn` **no bloquean el guardado**; solo `invalid_isbn`. El
  usuario decide qué dato conservar y siempre ve el aviso.
- Sin ISBN, el libro se guarda con `isSelfPublished: true` y `noIsbnReason` elegido por el
  usuario (`self_published`, `old`, `unknown`). No deducir el motivo.
- Al cambiar el ISBN, revalidar y limpiar `registryTitle`, `registryAuthors` y `differences`.
- Umbrales y pesos de puntuación en `packages/shared/src/constants`; sin números mágicos
  duplicados entre frontend y backend.
- Los proveedores se consultan **solo al enviar el formulario**, nunca por pulsación, y toda
  consulta pasa por la caché `isbnLookups` (TTL 30 días sobre `fetchedAt`).
- Google Books devuelve varias ediciones: mostrar hasta 5 candidatos puntuados y dejar elegir.
  No autocompletar con el primero sin confirmación.
- En `books` solo se guardan campos normalizados; el JSON crudo del proveedor queda en la caché.
- `checkedAt` y `fetchedAt` son instantes UTC en ISO 8601 y no intervienen en cálculos de negocio.
- No añadir `ownerId`, login, roles ni middleware de sesión.

## Seguridad

- **Secretos**: solo en `.env` (ignorado por git); se versiona `.env.example` con todas las
  variables y valores de ejemplo. Nunca commitear claves, tokens, cadenas de conexión reales
  ni datos personales. Si un secreto aparece en un diff, avisar al mantenedor.
- **Validación en backend siempre**: body, query, params y cabeceras relevantes se validan con
  Zod antes de usarse, aunque el frontend ya lo haga.
- **Autorización**: al ser una única biblioteca no hay control de acceso por usuario; si se
  añade, cada endpoint declara quién puede acceder y se comprueba en el service.
- **Respuestas**: sin stack traces, mensajes internos de Mongoose, rutas del servidor ni
  detalles crudos de proveedores. Todo pasa por `AppError` y el handler global.
- **OWASP en cada spec o funcionalidad nueva**, como mínimo:
  - A01 control de acceso: no confiar en IDs del cliente ni exponer campos innecesarios;
  - A02 fallos criptográficos: sin secretos en código ni en logs;
  - A03 inyección: queries parametrizadas y Zod en la frontera;
  - A04 diseño inseguro: paginación con máximo, límite de body y timeouts;
  - A05 configuración: `helmet`, CORS restringido, Swagger desactivado en producción;
  - A07 autenticación: rate limit en endpoints públicos, incluido `/api/isbn/:isbn`;
  - A09 logs: nunca tokens, claves, cuerpos completos ni datos personales;
  - A10 SSRF: solo URLs fijas de proveedores; `coverUrl` solo con esquema `https`.
- **Dependencias**: `pnpm audit` sin vulnerabilidades altas antes de entregar.
- **Documentación**: OpenAPI refleja `400`, `429` y `503` y no incluye datos reales.

## Uso de herramientas MCP

- **Context7**: consultar antes de usar una API de librería que no esté ya en el código
  (Express 5, Mongoose 8, TanStack Query, zod-to-openapi). No inventar firmas de memoria.
- **Chrome DevTools**: obligatorio al terminar cada funcionalidad visible. Abrir la app en
  `localhost` y comprobar consola sin errores, peticiones correctas (sin llamadas del navegador
  a los proveedores de ISBN), responsive a 375 px y 1280 px, y estados de carga, vacío y error.
- **MongoDB**: usar contra la instancia local de Docker para inspeccionar documentos, verificar
  índices y depurar consultas: índice único parcial en `isbn13`, índice TTL de `isbnLookups` y
  campos `validation`/`noIsbnReason` tras un CRUD.
- Si un MCP no está disponible, se indica en el resumen y se sustituye por tests y verificación
  manual; la tarea no se da por terminada por ello.

## Forma de trabajar

- Lee `docs/constitution.md` y la spec activa (`specs/NNN-*/`) antes de tocar código, y no
  implementes nada que no esté en ella.
- Sigue el proceso SDD de arriba y no pases de fase sin la aprobación explícita del mantenedor.
- Planificar antes de tocar código si el cambio afecta a más de dos archivos, al esquema de
  Mongo, a los contratos compartidos, a OpenAPI o a la lógica de puntuación.
- Consultar Context7 antes de introducir una dependencia o API nueva.
- Hacer solo lo pedido: sin funcionalidades extra ni refactors de código que ya funciona.
- Cambios pequeños y enfocados; el mantenedor agrupará un commit por cambio lógico.
- Orden de un cambio de contrato: `packages/shared` → OpenAPI → API → frontend.
- Incluir una nota breve de seguridad en cada spec o funcionalidad nueva (validación,
  autorización, datos sensibles).
- Al terminar, dejar los cambios sin commitear y resumir archivos tocados, decisiones y
  pendientes.

## Git

- **Los commits los realiza siempre el mantenedor. Los agentes nunca commitean ni hacen push.**
- No tocar el índice (`git add`, `git rm --cached`) ni preparar el commit salvo que se pida.
- Si se propone un mensaje de commit, usar Conventional Commits e indicarlo como sugerencia
  en el resumen, sin ejecutarlo.
- Solo lectura permitida: `git status`, `git diff`, `git log`.
- Nunca reescribir historial (`rebase`, `commit --amend`, `reset --hard`), ni `push --force`,
  ni crear etiquetas o ramas remotas.
- Para deshacer, limitarse a los archivos modificados en la tarea; ante cualquier duda,
  preguntar.

## Memoria

- Al empezar, leer `MEMORY.md` para conocer el estado del proyecto y las decisiones tomadas.
- Al terminar cada fase o tarea, actualizarlo: estado actual, decisiones importantes (con su
  porqué) y errores a evitar.
- Mantenerlo breve (máximo ~50 líneas): resumir o eliminar lo que ya no aporte.
- Si algo se convierte en regla permanente, proponer moverlo a `AGENTS.md`.
- Nunca guardar datos sensibles (claves, tokens, datos personales).
- En `MEMORY.md` va lo que cambia entre sesiones; en `AGENTS.md`, lo que se cumple siempre.

## Límites

- ✅ Siempre: validar con Zod y reutilizar los esquemas compartidos; actualizar OpenAPI;
  mantener los textos en español; escribir tests al tocar checksum o puntuación; manejar
  carga, vacío y error en la UI; aplicar OWASP en cada spec; mantener `.env.example` al día;
  usar pnpm y TypeScript estricto; dejar los cambios sin commitear y resumirlos.
- ✅ Verificación obligatoria: `pnpm test` y `pnpm check` en los paquetes afectados, y
  `pnpm build` si se tocó el frontend; actualizar `MEMORY.md` al cerrar cada fase o tarea.
- ⚠️ Pregunta antes: añadir dependencias (`pnpm add`), crear colecciones, campos o índices,
  cambiar estados o umbrales de validación, añadir un proveedor externo, migrar datos,
  introducir autenticación o un store global, crear ramas, cambiar de rama o usar `git stash`.
- 🚫 Nunca: usar `npm` o `yarn` ni generar `package-lock.json`/`yarn.lock`; desactivar
  `strict` o silenciar errores de tipos; escribir el spec OpenAPI a mano; llamar a los
  proveedores desde el navegador; commitear `.env` o secretos; devolver stack traces o
  detalles internos; confiar en la validación del cliente; aceptar `coverUrl` que no sea
  `https`; marcar `verified` sin fuente; guardar un ISBN con checksum inválido; borrar o
  sobrescribir datos sin migración y aviso; ejecutar operaciones destructivas con el MCP de
  MongoDB (`drop`, `deleteMany`, `updateMany`) o usarlo contra Atlas o producción; ejecutar
  `git commit`, `git push`, `git tag` o reescribir historial; cambiar el bundler o el framework.

## Verificación

```bash
pnpm --filter @bookvault/api test
pnpm --filter @bookvault/api check
pnpm --filter @bookvault/web test
pnpm --filter @bookvault/web check
```

O en todo el monorepo:

```bash
pnpm test
pnpm check
```

- **Si se tocó el frontend**: `pnpm --filter @bookvault/web build` (o `pnpm build`) sin errores.
- Checksum: ISBN-10 válido (`0-306-40615-2`), su ISBN-13 (`978-0-306-40615-7`), un dígito
  cambiado y un ISBN con guiones, cubiertos con tests unitarios.
- API con `docker compose up -d` y `pnpm --filter @bookvault/api dev`: `GET /health`, `/docs`
  y `/openapi.json` válido y completo.
- Flujo con Chrome DevTools: alta con ISBN válido (`verified`), discrepancia (`mismatch`, se
  guarda), sin ISBN (`no_isbn`, se guarda), checksum erróneo (rechazado), edición de ISBN
  (revalida y limpia datos anteriores) y borrado. Consola limpia, sin peticiones del navegador
  a Open Library o Google Books.
- MongoDB MCP tras el flujo: documento en `books` con el `validation.status` esperado, índice
  único parcial en `isbn13` e índice TTL en `isbnLookups`.
- Proveedor caído: timeout simulado y respuesta `503`, no `not_found`, también en la UI.
- Seguridad: `pnpm audit` sin vulnerabilidades altas, `.env` fuera de git, errores sin stack
  traces y Swagger no accesible con `NODE_ENV=production`.
- Responsive en 375 px y 1280 px.
- `git status` sin commits ni cambios de índice del agente, y `MEMORY.md` actualizado.