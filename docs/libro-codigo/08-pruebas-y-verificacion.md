# 08 — Pruebas y verificación

Este capítulo explica cómo se comprueba que el código funciona: qué se testea, con qué herramientas,
cómo se mockea la red y qué se verifica a mano con Chrome DevTools. También sirve como guía para
añadir una funcionalidad sin romper lo existente.

## 1. La estrategia en una frase

**Lógica pura con unitarios, HTTP con Supertest, datos con Mongo en memoria, interfaz con Testing
Library y flujo real con Chrome DevTools.** Sin dependencias de test fuera del stack aprobado.

## 2. Herramientas

| Herramienta | Para qué |
| --- | --- |
| Vitest | ejecutar tests unitarios y de integración |
| Supertest | lanzar peticiones HTTP contra `createApp()` sin abrir puerto |
| mongodb-memory-server | Mongo real en memoria para repositorios |
| Testing Library | renderizar componentes como los usa una persona |
| user-event | simular clics, teclado y escritura |
| jsdom | DOM de navegador para los tests de componentes |
| Chrome DevTools MCP | verificación visual, consola y red en el navegador real |

## 3. Dónde vive cada test

- `packages/shared/src/**/*.test.ts`: funciones puras y esquemas.
- `apps/api/src/**/*.test.ts`: servicios, rutas, errores, OpenAPI y seguridad.
- `apps/api/src/**/*.integration.test.ts`: Mongo real con `mongodb-memory-server`.
- `apps/web/src/**/*.test.ts`: lógica de presentación.
- `apps/web/src/**/*.test.tsx`: componentes y páginas con Testing Library.
- `tests/` en la raíz se reserva para e2e del monorepo cuando una spec lo pida.

Los tests viven junto al código: si mueves un archivo, su test se mueve con él.

## 4. Tests unitarios de `shared`

Cubren la lógica que no depende de HTTP ni de React:

- checksum ISBN-10/13 y conversión;
- normalización de ISBN;
- comparación de títulos y autoría;
- puntuación y ranking de candidatos;
- búsqueda normalizada, paginación y limpieza de texto;
- esquemas Zod (válidos e inválidos).

Ejemplo típico:

```ts
expect(isValidIsbn10('0-306-40615-2')).toBe(true);
expect(isValidIsbn10('0-306-40615-3')).toBe(false);
expect(isbn10ToIsbn13('0-306-40615-2')).toBe('9780306406157');
```

Por qué importa: un error aquí contamina API y web. Es la base del proyecto.

## 5. Tests de API

### Servicios con dobles

`books.service.test.ts` e `isbn.service.test.ts` inyectan repositorios y proveedores falsos. No
levantan Mongo ni llaman a internet. Así se prueban:

- `verified`, `mismatch`, `not_found`, `invalid_isbn`, `no_isbn`;
- respaldo Open Library → Google Books;
- `providers_unavailable` → `503`;
- caché y single-flight;
- alta, PATCH, borrado y errores de duplicado.

### Rutas con Supertest

```ts
const app = createApp({ checkDb, booksService: fakeService() });
const response = await request(app).post('/api/books').send({ title: 'Dune' });
expect(response.status).toBe(201);
```

Se prueba el contrato HTTP: códigos, cuerpos y validación. No se necesita un puerto real.

### Integración con Mongo

`*.integration.test.ts` usa `mongodb-memory-server` para probar:

- índice único parcial de `isbn13`;
- `$unset` al quitar ISBN;
- búsqueda multi-palabra y orden;
- TTL/upsert de `isbnLookups`;
- paginación y `countDocuments`.

### Seguridad

`security.test.ts` comprueba:

- `x-content-type-options: nosniff`;
- CORS permitido/denegado;
- `413` con cuerpo grande;
- `429` al superar el cupo;
- `400 invalid_json` con JSON roto.

`app.test.ts` comprueba `/health` 200/503 y que no se expone `x-powered-by`.

### OpenAPI

`openapi.test.ts` valida que el documento generado:

- tiene las rutas esperadas;
- documenta éxito y errores;
- no contiene esquemas escritos a mano;
- incluye los ejemplos de `invalid_json`.

## 6. Tests de web

### Lógica pura

- `list-query.test.ts`: parseo/serialización de URL, página fuera de rango, borrado.
- `payload.test.ts`: diff de PATCH, `null`, ISBN y motivo.
- `registry-merge.test.ts` y `candidate-merge.test.ts`: fusiones.
- `save-error.test.ts`: errores a campos/banner.
- `form-values.test.ts`: valores iniciales y `hasUnsavedChanges`.
- `format.test.ts`, `labels.test.ts`, `api-error.test.ts`, `http.test.ts`.

### Componentes y páginas

Se mockea `books.api.ts` o `fetch`; nunca hay red real.

- `list-page.test.tsx`: carga, vacío, sin resultados, error, URL, filtros, borrado y foco.
- `detail-page.test.tsx`: los cuatro estados, 404, error, borrado y foco.
- `form-page.test.tsx`: alta, edición, 409, 503, guardia y `beforeunload`.
- `book-form.test.tsx`: campos, validación, autoría, sin ISBN y panel ISBN.
- `router.test.tsx`: rutas, título del documento y foco de ruta.
- `app.test.tsx`: montaje con QueryClient y router.

### Patrón de un test de página

```tsx
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
const router = createMemoryRouter(
  [
    { path: '/', element: <ListPage /> },
    { path: '/books/:id', element: <p>Ficha</p> },
  ],
  { initialEntries: ['/'] },
);

render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);
```

- `createMemoryRouter` permite navegar sin URL real y soporta `useBlocker`.
- `retry: false` evita esperas.
- `gcTime: 0` limpia la caché entre tests.
- Se mockea el módulo de API, no `fetch` global, salvo en `http.test.ts`.

## 7. Comandos

```bash
pnpm install
pnpm test                 # shared + api + web
pnpm check                # typecheck + lint
pnpm build                # shared + api + web
pnpm --filter @bookvault/api test
pnpm --filter @bookvault/api check
pnpm --filter @bookvault/web test
pnpm --filter @bookvault/web build
pnpm --filter @bookvault/api openapi:export
```

`pnpm --filter @bookvault/web check` no existe: usa `pnpm check` en la raíz o
`typecheck` + `lint`.

## 8. Verificación manual con Chrome DevTools

La spec 004 exige comprobar la app real. Checklist:

1. **Consola**: sin errores. Solo avisos de desarrollo de Vite/React.
2. **Red**: solo `localhost:4000`. Cero peticiones a `openlibrary.org` o `googleapis.com`.
3. **Listado**: carga, vacío, sin resultados, error con reintento.
4. **Alta**: ISBN válido → `verified`; discrepancia → `mismatch`; sin ISBN → motivo.
5. **Comprobación**: una petición por clic; `invalid_isbn` bloquea; `503` conserva el formulario.
6. **Edición**: PATCH con solo cambios; cambiar ISBN avisa y revalida.
7. **Borrado**: confirmación en línea, foco de ida/vuelta, aviso en el listado.
8. **Guardia**: salir con cambios, recargar y cerrar pestaña.
9. **Responsive**: 375, 768 y 1280 sin scroll horizontal; fila apilada en móvil.
10. **Foco**: `h1` sin anillo; ficha y edición enfocan su título.
11. **Movimiento reducido**: transiciones a `0.01ms`.
12. **MongoDB MCP**: `validation.status`, `isbn13` único parcial, TTL de `isbnLookups`.

## 9. Cómo añadir una funcionalidad sin romper nada

Orden recomendado:

1. **Spec**: describe el qué y el porqué.
2. **Contrato**: si cambia un dato, empieza en `packages/shared` (Zod + tipos + constantes).
3. **OpenAPI**: documenta la ruta y los errores.
4. **API**: repositorio → service → controller → ruta.
5. **Web**: `books.api.ts` → hook de datos → componente/página.
6. **Tests**: unitario de lógica, HTTP de ruta, componente de UI y manual.
7. **Verificación**: `pnpm test`, `pnpm check`, `pnpm build`, Chrome DevTools.

Regla de oro: **no dupliques umbrales ni estados**. Si necesitas el máximo de sinopsis, importa
`BOOK_MAX_SYNOPSIS_LENGTH`; si necesitas un estado, importa el enum.

## 10. Errores comunes en tests

| Síntoma | Causa | Solución |
| --- | --- | --- |
| `useBlocker must be used within a data router` | `MemoryRouter` no es router de datos | usar `createMemoryRouter` |
| `scrollTo is not a function` | jsdom no implementa scroll | está stubbeado en `vitest.setup.ts` |
| `AbortSignal` incompatible | `Request` de Node vs jsdom | `vitest.setup.ts` sustituye `Request` |
| texto no encontrado por espacios | Testing Library normaliza espacios duros | usar `getByText` con regex o `within` |
| enlaces/etiquetas duplicadas | hay dos «Añadir libro» | `getAllByRole` o `within` |
| shared no compila | se consume `dist` | los scripts de web compilan shared antes |

## 11. Cobertura funcional

No se persigue un porcentaje ciego; se persigue que **cada requisito tenga una prueba o una
comprobación manual documentada**:

- checksum y normalización: unitarios;
- validación ISBN: servicio + rutas + panel;
- CRUD: servicio + repositorio + rutas;
- listado, ficha y formulario: páginas con Testing Library;
- accesibilidad y responsive: tests de foco + Chrome DevTools;
- seguridad: `security.test.ts` + `pnpm audit`.

## 12. Deuda actual

- `pnpm audit` marca 9 vulnerabilidades por rutas (2 críticas, 1 alta, 6 moderadas) en `zod`,
  `tinypool` y `vitest`/`@vitest/mocker`. Se resolverá en una spec de mantenimiento.
- Playwright y el flujo e2e automatizado quedan para la spec de despliegue.
- T10 de la spec 004 está pendiente: recorrido completo y cierre.

## 13. Resumen

- Unitarios para lógica pura, Supertest para HTTP, Mongo en memoria para datos, Testing Library para
  UI y Chrome DevTools para el flujo real.
- Sin red real en tests y sin llamadas del navegador a proveedores.
- `pnpm test`, `pnpm check` y `pnpm build` son la puerta mínima.
- Un cambio de contrato empieza en `shared` y termina en la UI, con OpenAPI en medio.
