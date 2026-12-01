# 06 — Web: listado y ficha

Este capítulo explica las dos pantallas de lectura: la biblioteca paginada y la ficha de un libro.
La idea central del listado es que **la URL es la fuente de verdad**: búsqueda, filtro, orden y
página se pueden recargar, compartir y restaurar con atrás/adelante.

## 1. `list-query.ts`: URL ↔ consulta

### Parsear

```ts
export function parseListSearchParams(params: URLSearchParams): BookListQuery {
  const q = parseSearch(params.get('q'));
  const status = parseStatus(params.get('status'));

  return {
    page: parsePage(params.get('page')),
    limit: BOOK_PAGE_DEFAULT,
    sort: parseSort(params.get('sort')),
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
  };
}
```

Reglas:

- `limit` no se acepta desde fuera: siempre 20. Así nadie pide 10 000 de golpe.
- `page` no numérica o menor que 1 → 1.
- `q` vacía o de más de 100 caracteres → sin búsqueda.
- `status` fuera de los cuatro estados → sin filtro.
- `sort` fuera del enum → `created_desc`.

Cada parámetro cae a su valor por defecto **sin romper la pantalla**.

### Serializar

```ts
export function toListSearchParams(query: BookListQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.page !== 1) params.set('page', String(query.page));
  if (query.q) params.set('q', query.q);
  if (query.status) params.set('status', query.status);
  if (query.sort !== BOOK_DEFAULT_SORT) params.set('sort', query.sort);
  return params;
}
```

Solo se escribe lo que difiere del valor por defecto. La URL queda limpia: `/` en vez de
`/?page=1&sort=created_desc`.

### Normalizar la página

```ts
export function normalizePageAfterResponse(meta, currentPage): number {
  if (meta.total === 0) return 1;
  const lastPage = Math.max(1, meta.totalPages);
  return Math.min(Math.max(currentPage, 1), lastPage);
}
```

Si el usuario pide la página 5 y solo hay 3, se corrige a la 3.

### Página tras borrar

```ts
export function pageAfterDelete(meta, currentPage, deletedInPage): number {
  if (!deletedInPage) return currentPage;
  const remaining = Math.max(0, meta.total - 1);
  if (remaining === 0) return 1;
  const lastPage = Math.max(1, Math.ceil(remaining / meta.limit));
  return Math.min(currentPage, lastPage);
}
```

Si borras el único libro de la página 2, se retrocede a la 1.

### Filtros activos

```ts
export function hasActiveFilters(query) {
  return Boolean(query.q || query.status);
}
```

El orden no cambia el número de resultados; solo la búsqueda y el estado lo hacen. Por eso el orden
no convierte un catálogo vacío en «sin resultados».

## 2. `ListPage`: consulta y estados

```tsx
const [searchParams, setSearchParams] = useSearchParams();
const location = useLocation();
const navigate = useNavigate();
const query = useMemo(() => parseListSearchParams(searchParams), [searchParams]);
const [searchInput, setSearchInput] = useState(query.q ?? '');
const [announcement, setAnnouncement] = useState('');
const searchInputRef = useRef<HTMLInputElement>(null);
const { data, error, isPending, isError, isFetching, refetch } = useBooks(query);
```

### La URL manda

```tsx
useEffect(() => {
  setSearchInput(query.q ?? '');
}, [query.q]);
```

Si el usuario usa atrás/adelante, el campo de búsqueda se sincroniza con la URL.

### Normalizar parámetros inválidos

```tsx
useEffect(() => {
  const canonical = toListSearchParams(query).toString();
  if (canonical !== searchParams.toString()) {
    setSearchParams(canonical, { replace: true });
  }
}, [query, searchParams, setSearchParams]);
```

Se usa `replace` para no llenar el historial con correcciones.

### Corregir página fuera de rango

```tsx
useEffect(() => {
  if (!data) return;
  const normalized = normalizePageAfterResponse(data.meta, query.page);
  if (normalized !== query.page) {
    applyQuery({ page: normalized }, true);
  }
}, [data, query.page, applyQuery]);
```

### Cambios de búsqueda, filtro y orden

```tsx
const applyQuery = useCallback((changes, replace = false) => {
  const next = toListSearchParams({ ...query, ...changes });
  setSearchParams(next, { replace });
}, [query, setSearchParams]);

const submitSearch = () => {
  const term = searchInput.trim();
  applyQuery({ q: term === '' ? undefined : term.slice(0, 100), page: 1 });
};
```

Siempre se vuelve a la página 1 al cambiar búsqueda, estado u orden.

### Estados visuales

```tsx
const showEmpty = !isPending && !isError && data !== undefined && total === 0 && !activeFilters;
const showNoResults = !isPending && !isError && data !== undefined && total === 0 && activeFilters;
const showList = !isPending && !isError && data !== undefined && total > 0;
```

Cuatro estados distintos:

1. **Carga**: esqueletos de 8 filas.
2. **Vacío**: catálogo sin libros → «Añadir el primer libro».
3. **Sin resultados**: hay filtros pero cero coincidencias → «Limpiar búsqueda».
4. **Error**: mensaje y «Reintentar».

### Anuncio con `aria-live`

```tsx
<p className="sr-only" role="status" aria-live="polite">{announcement}</p>
```

Se anuncia el borrado y los cambios de página. El texto es invisible pero lo lee el lector de
pantalla.

## 3. `BookRow`: una fila accesible

```tsx
const handleRowClick = (event) => {
  if ((event.target as HTMLElement).closest('a, button')) return;
  navigate(detailPath);
};

return (
  <li className={styles.row} onClick={handleRowClick}>
    <div className={styles.main}>
      <Cover title={book.title} coverUrl={book.coverUrl} />
      <div className={styles.text}>
        <Link to={detailPath} className={styles.title}>{book.title}</Link>
        <span>{formatAuthors(book.authors)}</span>
        {book.isbn13 ? <span>{formatIsbn(book.isbn13)}</span> : null}
      </div>
    </div>
    <div className={styles.meta}><StatusBadge status={book.validation.status} /></div>
    <div className={styles.actions}>
      <Link to={`${detailPath}/edit`} aria-label={`Editar ${book.title}`}>
        <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
      </Link>
      <DeleteBookAction book={book} onDeleted={onDeleted} />
    </div>
  </li>
);
```

- El título es un enlace real: funciona con teclado y lector de pantalla.
- Pulsar el resto de la fila también navega.
- Las acciones (`a`, `button`) detienen la propagación y no abren la ficha.
- En móvil la fila se apila: portada+texto, badge y acciones.

## 4. `ListControls`: búsqueda explícita

```tsx
<form role="search" onSubmit={(event) => { event.preventDefault(); onSearchSubmit(); }}>
  <label htmlFor="catalog-search">Buscar</label>
  <input
    ref={searchInputRef}
    id="catalog-search"
    type="search"
    value={searchValue}
    onChange={(event) => onSearchChange(event.target.value)}
    maxLength={100}
  />
  <Button type="submit">Buscar</Button>
</form>
```

- La búsqueda **no** se envía en cada pulsación: solo al enviar el formulario (botón o Enter).
- `maxLength` coincide con el contrato.
- El filtro de estado usa `SAVED_VALIDATION_STATUSES`; el orden, `BOOK_SORT_VALUES`.
- «Limpiar filtros» solo aparece si hay búsqueda o estado activos.

## 5. `Pagination`

```tsx
<p className="sr-only" role="status" aria-live="polite">
  Página {meta.page} de {lastPage}
</p>
<Button onClick={() => onPageChange(meta.page - 1)} disabled={disabled || meta.page <= 1}>
  Anterior
</Button>
<Button onClick={() => onPageChange(meta.page + 1)} disabled={disabled || meta.page >= meta.totalPages}>
  Siguiente
</Button>
```

- Los botones se deshabilitan cuando no aplican.
- El cambio de página se anuncia.
- `disabled` durante `isFetching` evita pulsaciones dobles mientras llega la página.

## 6. `DeleteBookAction`: confirmación en línea

```tsx
useEffect(() => {
  if (confirming) {
    confirmButtonRef.current?.focus();
    return;
  }
  if (restoreFocusRef.current) {
    restoreFocusRef.current = false;
    deleteButtonRef.current?.focus();
  }
}, [confirming]);
```

Estados:

1. Botón «Eliminar» con icono y `aria-label`.
2. Al pulsar, se sustituye por «Confirmar eliminación» + «Cancelar». El foco va al confirmar.
3. Al cancelar, el foco vuelve al botón original (que se remonta).
4. Al confirmar, se llama a la mutación; si el servidor responde 404, se trata como ya eliminado.
5. El listado invalida la caché, anuncia el resultado y ajusta la página si hace falta.

No hay `window.confirm` ni modal: la confirmación vive en la propia fila.

## 7. `DetailPage`: la ficha

```tsx
const { id } = useParams<{ id: string }>();
const validId = isValidBookId(id);
const bookQuery = useBook(validId && id ? id : null);
const book = bookQuery.data;
useDocumentTitle(book?.title ?? 'Ficha del libro');
```

- Un id inválido **no hace petición** y muestra «Este libro no existe».
- Mientras carga: esqueletos con las medidas de portada y texto.
- 404: estado de no encontrado con enlace al listado.
- Otro error: `ErrorState` con «Reintentar».
- Si existe: portada, título, autoría, ISBN, año, editorial, sinopsis, validación, fechas y acciones.

### Sinopsis como texto plano

```tsx
{book.synopsis.split(/\n{2,}/).map((paragraph, index) => (
  <p key={index}>{paragraph}</p>
))}
```

No se interpreta HTML: React escapa el texto. Los párrafos se separan por líneas en blanco.

### Validación

`ValidationSummary` presenta:

- `verified`: badge + fecha + «El registro coincide…» + diferencias.
- `mismatch`: badge + fecha + «Hay diferencias…» + diferencias.
- `not_found`: badge + fecha + aviso de que se conservan los datos.
- `no_isbn`: badge + motivo declarado.

`DifferencesList` muestra pares etiqueta/valor:

```tsx
<dl>
  {differences.map((difference) => (
    <div key={difference.field}>
      <dt>{differenceFieldLabel(difference.field)}</dt>
      <dd>
        <span>Enviado: {difference.submitted}</span>
        <span>Registro: {difference.registry}</span>
      </dd>
    </div>
  ))}
</dl>
```

En móvil se apilan; no hay tabla con scroll horizontal.

### Borrado desde la ficha

`ConfirmInline` enfoca «Confirmar eliminación» al abrir y permite cancelar con Escape. Al cancelar,
`DetailPage` devuelve el foco a «Eliminar». Al confirmar, navega al listado con un `flash`:
«Libro eliminado: …». El listado lo anuncia y limpia el estado.

### Foco al entrar

El `h1` se pinta cuando termina la carga. El `AppShell` espera con `MutationObserver` y lo enfoca.
El foco del título no muestra anillo; es un encabezado, no un control.

## 8. Caché e invalidación

`useBooks` y `useBook` leen de TanStack Query. Las mutaciones:

- alta/edición: `setQueryData(detail(id), book)` e invalidan `lists()`;
- borrado: `removeQueries(detail(id))` e invalidan `lists()`.

El listado usa `keepPreviousData` para no parpadear al paginar o filtrar.

## 9. Accesibilidad del listado y la ficha

- `aria-busy` en la sección mientras carga.
- `role="status"` y `aria-live="polite"` para anuncios.
- Un `h1` por pantalla y `h2` para secciones.
- Foco visible en enlaces y botones.
- Objetivos de 40×40 px en acciones de fila.
- Textos alternativos en portadas; el sustituto es decorativo.
- Sin scroll horizontal a 375, 768 y 1280 px.

## 10. Verificación

```bash
pnpm --filter @bookvault/web test src/features/books/list/list-page.test.tsx
pnpm --filter @bookvault/web test src/features/books/detail/detail-page.test.tsx
```

Manual:

1. Abre `/?q=dune&status=verified&sort=title_asc&page=2`; recarga y comprueba que se mantiene.
2. Pulsa atrás/adelante; el campo y los filtros cambian con la URL.
3. Borra el único libro de una página; debe retroceder.
4. Abre una ficha; el foco debe estar en el título.
5. Abre «Eliminar» y cancela; el foco vuelve a «Eliminar».
6. Revisa 375 px: la fila se apila y no hay scroll horizontal.

## 11. Resumen

- La URL es el estado del listado; TanStack Query es el estado del servidor.
- Búsqueda, filtro y orden se envían con acciones explícitas.
- Carga, vacío, sin resultados y error son estados distintos.
- La ficha muestra la validación sin depender del color.
- El foco y los anuncios `aria-live` forman parte del comportamiento, no son un extra.
