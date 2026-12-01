# 05 — Web: arranque, shell y componentes

Este capítulo explica cómo se monta la aplicación React, cómo se organiza la navegación, cómo sale
la red y cómo se construyen los componentes visuales reutilizables. Es la base sobre la que se
apoyan el listado, la ficha y el formulario.

## 1. `main.tsx`: el punto de montaje

```tsx
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './styles/global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('No se encontró el elemento raíz');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

- Las fuentes se sirven desde el paquete, no desde un CDN.
- `global.css` importa `tokens.css`.
- `StrictMode` ejecuta doble los efectos en desarrollo para detectar problemas; no afecta a
  producción.
- Si falta `#root`, se falla con un mensaje claro en vez de renderizar en `null`.

## 2. `app.tsx`: caché y router

```tsx
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => failureCount < 1 && isRetryableApiError(error),
      },
    },
  });
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
```

- `staleTime: 30 s`: durante 30 segundos una consulta se considera fresca.
- Solo se reintenta **una vez** y solo si el error es de red, timeout o 5xx. Un `400` o `404` no se
  reintenta: no va a cambiar.
- El `QueryClient` se crea una vez y se comparte.
- `createQueryClient` se exporta para que los tests creen una caché aislada.

## 3. `router.tsx`: rutas

```tsx
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <ListPage /> },
      { path: 'books/new', element: <FormPage mode="create" /> },
      { path: 'books/:id', element: <DetailPage /> },
      { path: 'books/:id/edit', element: <FormPage mode="edit" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
```

- El shell es el padre: se mantiene en todas las pantallas.
- `index: true` hace que `/` sea el listado; no hay landing.
- `:id` es un parámetro de ruta que se lee con `useParams`.
- `*` captura rutas desconocidas.
- `createBrowserRouter` es un **router de datos**, requisito de `useBlocker`.

## 4. `lib/http.ts`: la única salida de red

```ts
export async function httpJson(path, { method = 'GET', body, signal, timeoutMs = 15_000 } = {}) {
  const controller = new AbortController();
  const url = `${apiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 204) return null;

    const text = await response.text();
    const payload = text === '' ? undefined : decodeJson(text);

    if (!response.ok) {
      throw parseErrorEnvelope(payload, response.status) ?? new ApiError('http_error', response.status);
    }

    if (payload === undefined) throw new ApiError(INVALID_RESPONSE, response.status);
    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(timedOut ? TIMEOUT_ERROR : NETWORK_ERROR, 0);
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', forwardAbort);
  }
}
```

Por qué así:

- **Un único punto**: cambiar la URL, el timeout o las cabeceras se hace aquí.
- **Timeout propio**: 15 s; al vencer, `AbortController` cancela el `fetch`.
- **Abort externo**: si TanStack Query cancela la consulta, se reenvía al `fetch`.
- **204**: respuesta sin cuerpo; se devuelve `null`.
- **JSON inválido del servidor**: se convierte en `invalid_response`, no en un `JSON.parse` suelto.
- **Errores**: el sobre del contrato se parsea; si no cumple, se usa un código HTTP genérico.

`apiBaseUrl` lee `VITE_API_URL` y elimina barras finales. Si no existe, usa
`http://localhost:4000`. El navegador nunca llama a Open Library ni Google Books.

## 5. `lib/api-error.ts`: errores traducidos

```ts
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly issues: FieldIssue[];

  constructor(code: string, status: number, issues: FieldIssue[] = []) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.issues = issues;
  }
}
```

- `code`: código del servidor (`validation_error`, `isbn_exists`, `book_not_found`…) o propio
  (`network_error`, `timeout_error`, `invalid_response`).
- `status`: HTTP.
- `issues`: errores de campo del contrato.

`messageForApiError` mapea códigos a textos en español. Nunca muestra el mensaje crudo del servidor.
`isRetryableApiError` decide si tiene sentido reintentar.

## 6. Utilidades de presentación

### `format.ts`

- `formatDate` y `formatCheckedAt` usan `Intl.DateTimeFormat` con `es-ES`.
- `formatAuthors`: «A», «A y B», «A, B y C»; sin autoría devuelve «Sin autoría».
- `formatIsbn`: elimina guiones y espacios; no inventa agrupaciones.
- `formatScore`: porcentaje con `Intl.NumberFormat`.
- `formatCount`: «1–20 de 43».

Se les pueden pasar `locale` y `timeZone` en los tests para que sean deterministas.

### `labels.ts`

Tablas de estado → texto e icono Lucide. `statusIcon` devuelve un componente de icono; el estado se
distingue por icono y texto, nunca solo por color.

### `query-keys.ts`

```ts
export const bookKeys = {
  all: ['books'] as const,
  lists: () => [...bookKeys.all, 'list'] as const,
  list: (query) => [...bookKeys.lists(), query] as const,
  details: () => [...bookKeys.all, 'detail'] as const,
  detail: (id) => [...bookKeys.details(), id] as const,
};
```

Centralizar las claves evita literales dispersos y permite invalidar por prefijo:
`invalidateQueries({ queryKey: bookKeys.lists() })`.

### `flash.ts`

El aviso de éxito viaja en `location.state.flash`. `flashOf` valida que sea un objeto con una cadena
y lo devuelve; la pantalla lo consume una sola vez con `replace`.

### `book-id.ts` y `use-document-title.ts`

- `isValidBookId` evita pedir una ficha con un id imposible.
- `useDocumentTitle` actualiza `document.title` con el patrón «Pantalla · BookVault».

## 7. `AppShell`: estructura y foco

```tsx
export function AppShell() {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;

    let observer: MutationObserver | undefined;

    const focusTarget = () => {
      const target =
        main.querySelector<HTMLElement>('[data-route-focus]') ??
        main.querySelector<HTMLElement>('h1');
      if (!target) return false;

      if (!target.hasAttribute('tabindex') && target.tagName !== 'INPUT') {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });
      return true;
    };

    if (!focusTarget()) {
      observer = new MutationObserver(() => {
        if (focusTarget()) observer?.disconnect();
      });
      observer.observe(main, { childList: true, subtree: true });
    }

    return () => observer?.disconnect();
  }, [location.pathname]);

  return (
    <>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link to="/" className={styles.brand}>BookVault</Link>
          <nav aria-label="Navegación principal">
            <NavLink to="/" end>Biblioteca</NavLink>
          </nav>
          <Link to="/books/new" className={buttonClassName('primary', styles.addButton)}>
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            Añadir libro
          </Link>
        </div>
      </header>
      <main ref={mainRef} className={styles.main}>
        <div className={styles.container}><Outlet /></div>
      </main>
      <ScrollRestoration />
    </>
  );
}
```

Puntos clave:

- **Foco de ruta**: al cambiar de pathname se enfoca el `h1` o un elemento con `data-route-focus`
  (la edición usa el campo de título).
- **MutationObserver**: la ficha y la edición pintan su título después de cargar; el observer espera
  a que exista en vez de perder el foco en los esqueletos.
- **ScrollRestoration**: React Router restaura la posición al volver atrás.
- **Barra de 64 px** con marca, navegación y acción primaria. En móvil se oculta «Biblioteca».
- El foco del `h1` no muestra anillo: `global.css` lo suprime solo para `h1[tabindex='-1']`; los
  controles conservan `:focus-visible`.

## 8. Componentes de interfaz

| Componente | Responsabilidad | Detalle |
| --- | --- | --- |
| `Button` | botón con variantes `primary`, `secondary`, `ghost` | `buttonClassName` reutiliza estilos en enlaces |
| `Field` | label visible, ayuda, error y `aria-describedby` | el control se pasa como función |
| `Input` / `Textarea` | controles con tokens y `ref` como prop | React 19 permite `ref` sin `forwardRef` |
| `StatusBadge` | estado con icono + texto | nunca solo color |
| `Cover` | portada o sustituto monocromo | `onError` cambia a sustituto; el sustituto es decorativo |
| `Skeleton` | bloque plano de carga | sin shimmer ni pulso |
| `EmptyState` | vacío o sin resultados | título, descripción y acción |
| `ErrorState` | error con «Reintentar» | icono y texto |
| `ConfirmInline` | confirmación en línea | foco al confirmar y Escape para cancelar |

### `Field`

```tsx
export function Field({ id, label, help, error, children }) {
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        'aria-invalid': Boolean(error),
      })}
      {help && !error ? <p id={helpId}>{help}</p> : null}
      {error ? <p id={errorId}><TriangleExclamationPoint aria-hidden />{error}</p> : null}
    </div>
  );
}
```

El patrón «render prop» permite que el mismo `Field` envuelva un `input`, un `textarea` o un control
personalizado sin duplicar etiquetas ni ARIA.

### `Cover`

```tsx
const [failed, setFailed] = useState(false);

if (coverUrl && !failed) {
  return <img src={coverUrl} alt={`Portada de ${title}`} loading="lazy" onError={() => setFailed(true)} />;
}

return <span aria-hidden="true">{title.trim().charAt(0).toUpperCase() || '?'}</span>;
```

La portada solo acepta `https` por contrato; si falla la carga, se muestra la inicial. El sustituto
es decorativo porque el título siempre está al lado como texto.

## 9. Estilos: tokens y CSS Modules

`tokens.css` define variables:

```css
:root {
  --bg: #ffffff;
  --surface: #fafafa;
  --text: #0f0f10;
  --text-muted: #6b7280;
  --border: rgba(0, 0, 0, 0.08);
  --focus-ring: rgba(15, 15, 16, 0.4);
  --text-body: 15px;
  --space-4: 16px;
  --radius-sm: 8px;
  --radius-card: 14px;
  --control-height: 40px;
  --ghost-height: 40px;
  --duration-fast: 150ms;
  --duration-base: 200ms;
}
```

Reglas del proyecto:

- Ningún componente usa hex, tamaños o espaciados sueltos: todo sale de tokens.
- CSS Modules: cada componente importa `styles` y usa `styles.clase`.
- Sin sombras, degradados decorativos, glassmorphism ni colores de acento.
- El único color de la interfaz son las portadas.
- El halo radial solo existe detrás de la cabecera del listado.
- `prefers-reduced-motion` baja los tokens de duración a `0.01ms`; así no hace falta `!important`.

`global.css` aporta reset, tipografía, foco visible, `.sr-only` y la excepción del `h1`. El foco es
obligatorio en controles; el título enfocado por script no lo necesita.

## 10. Accesibilidad de esta capa

- Un `h1` por pantalla.
- Labels visibles y `aria-describedby` para ayuda/error.
- Iconos con `aria-hidden` cuando el texto ya explica; `aria-label` cuando el botón es solo icono.
- Objetivos táctiles de 40×40 px.
- `aria-live` en resultados de validación, borrado y paginación.
- Foco visible con anillo de 2 px y offset de 2 px.
- Sin dependencia exclusiva del color.

## 11. Verificación

```bash
pnpm --filter @bookvault/web test src/app.test.tsx src/router.test.tsx
pnpm --filter @bookvault/web build
```

En el navegador:

- La barra superior se mantiene al navegar.
- El título del documento cambia por pantalla.
- Al entrar en la ficha, el foco está en el `h1` y no se ve anillo.
- `VITE_API_URL` es la única URL de red; busca `openlibrary` en la pestaña Network y no debe
  aparecer.

## 12. Resumen

- `main.tsx` monta, `app.tsx` provee caché y router, `router.tsx` declara pantallas.
- `http.ts` es la única salida; `ApiError` traduce fallos.
- `AppShell` concentra navegación, foco y scroll.
- Los componentes UI son pequeños, accesibles y consumen tokens.
- La estética se construye con tipografía, espacio y borde, no con color ni sombras.
