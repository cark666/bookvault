# 07 — Web: formulario, comprobación de ISBN y guardia de cambios

Este es el capítulo más denso de la web. El formulario tiene que:

1. validar en el navegador con el mismo contrato que la API;
2. permitir comprobar el ISBN una vez por acción;
3. mostrar `verified`, `mismatch`, `not_found`, `invalid_isbn` y proveedores caídos;
4. aplicar datos del registro solo con confirmación;
5. guardar un alta o un `PATCH` con solo cambios;
6. no perder datos al salir.

## 1. Modelo del formulario: `form-values.ts`

```ts
export const bookFormSchema = bookCreateRequestSchema;
export type BookFormValues = z.input<typeof bookFormSchema>;
```

`BookFormValues` es el tipo **de entrada**: permite cadenas vacías en los inputs. El resolver de Zod
las transforma al tipo de salida `BookCreateRequest`.

```ts
export function emptyFormValues(): BookFormValues {
  return { title: '', authors: [], synopsis: '', isbn: '', publisher: '', coverUrl: '' };
}

export function formValuesFromBook(book: Book): BookFormValues {
  return {
    title: book.title,
    authors: [...book.authors],
    synopsis: book.synopsis ?? '',
    isbn: book.isbn13 ?? '',
    ...(book.publishedYear !== undefined ? { publishedYear: book.publishedYear } : {}),
    publisher: book.publisher ?? '',
    coverUrl: book.coverUrl ?? '',
    ...(book.noIsbnReason ? { noIsbnReason: book.noIsbnReason } : {}),
  };
}
```

### El interruptor vive fuera de RHF

El esquema compartido es `.strict()`: no acepta un campo `noIsbn`. Por eso el interruptor es estado
de React (`useState`) y no forma parte de los valores de react-hook-form.

```ts
const initialNoIsbn = initialBook ? !initialBook.isbn13 : false;
const [noIsbn, setNoIsbn] = useState(initialNoIsbn);
```

Al activarlo se limpia el ISBN; al desactivarlo se limpia el motivo. El resolver normaliza el `null`
de los radios:

```ts
const formResolver: Resolver<BookFormValues, unknown, BookCreateRequest> = (values, context, options) =>
  baseResolver({ ...values, noIsbnReason: values.noIsbnReason ?? undefined }, context, options);
```

### Cambios sin guardar

```ts
export function hasUnsavedChanges(isDirty: boolean, noIsbn: boolean, initialNoIsbn: boolean): boolean {
  return isDirty || noIsbn !== initialNoIsbn;
}
```

`isDirty` no ve el interruptor, que vive fuera de RHF. Por eso se combina a mano.

## 2. Resolver y errores de campo

`useForm` se declara con tres genéricos:

```ts
useForm<BookFormValues, unknown, BookCreateRequest>({
  resolver: formResolver,
  defaultValues: initialBook ? formValuesFromBook(initialBook) : emptyFormValues(),
});
```

- Entrada: `BookFormValues`.
- Contexto: `unknown`.
- Salida: `BookCreateRequest`.

`handleSubmit(handleValid, handleInvalid)`:

- Si Zod falla, `handleInvalid` busca el primer error y enfoca ese campo.
- Si Zod pasa, `handleValid` recibe el cuerpo transformado.

Los errores del servidor se mapean con `mapSubmitError` y se colocan con `setError`. El primer issue
recibe el foco.

## 3. Campos del formulario

Orden visual:

1. ISBN y panel de comprobación.
2. Aviso de descarte si el ISBN cambia.
3. Título.
4. Autoría.
5. Año y editorial.
6. Portada.
7. Sinopsis con contador.
8. Interruptor sin ISBN y motivos.
9. Avisos de error, guardia de salida y acciones.

### Título

```tsx
<Field id="book-title" label="Título" error={titleError}>
  {(controlProps) => (
    <Input
      {...register('title')}
      {...controlProps}
      autoComplete="off"
      {...(mode === 'edit' && initialBook ? { 'data-route-focus': '' } : {})}
    />
  )}
</Field>
```

En edición, el `input` lleva `data-route-focus`; el shell lo enfoca al abrir la pantalla.

### Autoría: `authors-field.tsx`

```tsx
const authors = useWatch({ control, name: 'authors' }) ?? [];

const addAuthor = () => setValue('authors', [...authors, ''], { shouldDirty: true });
const removeAuthor = (index) =>
  setValue('authors', authors.filter((_, position) => position !== index), { shouldDirty: true });
```

- Lista de 0 a 20.
- Cada fila tiene label oculto («Autoría 1») para lectores de pantalla.
- `shouldDirty: true` marca el formulario como modificado.
- El botón de quitar es un ghost de 40×40 con `aria-label`.

### Sin ISBN: `no-isbn-field.tsx`

```tsx
<input
  id="book-no-isbn"
  type="checkbox"
  role="switch"
  checked={checked}
  onChange={(event) => onToggle(event.target.checked)}
/>
<label htmlFor="book-no-isbn">Este libro no tiene ISBN</label>

{checked ? (
  <fieldset>
    <legend>Motivo</legend>
    {NO_ISBN_REASONS.map((reason) => (
      <label key={reason}>
        <input type="radio" value={reason} {...register('noIsbnReason')} />
        {reasonLabel(reason)}
      </label>
    ))}
  </fieldset>
) : null}
```

- El motivo es obligatorio; sin él, Zod no deja guardar.
- No se deduce el motivo: lo elige la persona (`self_published`, `old`, `unknown`).
- El interruptor y los radios tienen objetivos de 40 px.

### Sinopsis

```tsx
<Textarea rows={8} maxLength={BOOK_MAX_SYNOPSIS_LENGTH} {...register('synopsis')} {...controlProps} />
<p aria-label="Caracteres de sinopsis">{synopsisLength} / {BOOK_MAX_SYNOPSIS_LENGTH}</p>
```

El contador usa la longitud actual. El texto se guarda como texto plano, nunca como HTML.

### Portada

`httpsUrlSchema` exige `https`. Un `http`, `javascript:` o texto libre produce error junto al campo.
La portada no se pinta como imagen si no cumple.

## 4. Comprobación de ISBN: `use-isbn-check.ts`

### Payload

```ts
export function isbnCheckPayload(values: BookFormValues): IsbnValidateRequest | null {
  const isbn = (values.isbn ?? '').trim();
  const title = (values.title ?? '').trim();
  if (isBlank(isbn) || isBlank(title)) return null;

  const authors = trimAuthors(values.authors);
  const publishedYear = yearValue(values.publishedYear);
  const publisher = (values.publisher ?? '').trim();

  return {
    isbn,
    title,
    authors,
    ...(publishedYear !== undefined ? { publishedYear } : {}),
    ...(publisher !== '' ? { publisher } : {}),
  };
}
```

Se exige título e ISBN porque el contrato los usa para comparar. No se consulta por pulsación.

### Snapshot y obsolescencia

```ts
export function isCheckStale(snapshot: IsbnValidateRequest, values: BookFormValues): boolean {
  const currentYear = yearValue(values.publishedYear) ?? null;

  return (
    isbnSignature(snapshot.isbn) !== isbnSignature(values.isbn) ||
    snapshot.title.trim() !== (values.title ?? '').trim() ||
    !sameAuthors(snapshot.authors, trimAuthors(values.authors)) ||
    (snapshot.publishedYear ?? null) !== currentYear ||
    (snapshot.publisher ?? '') !== (values.publisher ?? '').trim()
  );
}
```

El `snapshot` guarda lo que se envió. Si algo cambia, el resultado se marca obsoleto y no se puede
aplicar. Si cambia el ISBN, además se limpia el bloqueo por `invalid_isbn`.

### Mutación explícita

```ts
export function useIsbnCheck(): IsbnCheck {
  const [snapshot, setSnapshot] = useState<IsbnValidateRequest | null>(null);
  const [response, setResponse] = useState<IsbnValidateResponse | null>(null);
  const mutation = useMutation({ mutationFn: (request) => validateIsbn(request) });

  const check = async (request) => {
    setSnapshot(request);
    setResponse(null);
    const result = await mutation.mutateAsync(request);
    setResponse(result);
    return result;
  };

  const reset = () => {
    setSnapshot(null);
    setResponse(null);
    mutation.reset();
  };

  return { snapshot, response, error: mutation.error, isChecking: mutation.isPending, check, reset };
}
```

Es una mutación, no una consulta: se ejecuta solo cuando la persona pulsa «Comprobar ISBN».

## 5. Panel de resultado: `isbn-check-panel.tsx`

El panel anuncia con `aria-live="polite"`:

```tsx
<div aria-live="polite" aria-atomic="true">
  {isChecking ? <p>Comprobando el ISBN…</p> : null}
  {error && invalidIsbn ? (
    <StatusLine status="invalid_isbn" message={messageForApiError(error)} />
  ) : null}
  {error && !invalidIsbn ? (
    <p>{messageForApiError(error)}</p>
  ) : null}
  {response?.status === 'verified' ? (
    <VerifiedResult response={response} isStale={isStale} onUseRegistry={onUseRegistry} />
  ) : null}
  {response?.status === 'mismatch' ? (
    <MismatchResult
      response={response}
      isStale={isStale}
      onUseRegistry={onUseRegistry}
      onKeepMine={onKeepMine}
    />
  ) : null}
  {response?.status === 'not_found' ? (
    <NotFoundResult
      response={response}
      isStale={isStale}
      onSelectCandidate={onSelectCandidate}
    />
  ) : null}
  {response && isStale ? <p>Los datos han cambiado…</p> : null}
</div>
```

### `verified`

Muestra el registro y un botón «Completar con el registro». Solo rellena campos vacíos. Si el
resultado es obsoleto, el botón se deshabilita.

### `mismatch`

Muestra diferencias y dos acciones:

- «Usar datos del registro»: sustituye título, autoría y sinopsis; año y editorial salen de las
  diferencias. La portada no viaja en la respuesta y no se toca.
- «Mantener los míos»: cierra el panel sin cambiar nada.

Nunca se sustituye sin confirmación.

### `not_found`

Muestra hasta cinco candidatos ordenados por puntuación. Elegir uno completa **solo campos vacíos** y
no cambia el ISBN escrito.

### `invalid_isbn`

Marca el campo ISBN y bloquea el guardado hasta corregirlo. Al cambiar el ISBN, el error se limpia.

### `429`, `503` y red

Conservan el formulario, explican qué pasó y ofrecen «Reintentar». No se inventa un estado.

## 6. Fusiones: `registry-merge.ts` y `candidate-merge.ts`

### Registro

```ts
if (response.status === 'mismatch') {
  return {
    ...values,
    title: response.registryTitle,
    authors: [...response.registryAuthors],
    ...(response.registrySynopsis ? { synopsis: response.registrySynopsis } : {}),
    ...(year !== undefined ? { publishedYear: year } : {}),
    ...(publisher !== undefined ? { publisher } : {}),
  };
}

return {
  ...values,
  title: isBlank(values.title) ? response.registryTitle : values.title,
  authors: trimAuthors(values.authors).length > 0 ? values.authors : [...response.registryAuthors],
  ...(isBlank(values.synopsis) && response.registrySynopsis ? { synopsis: response.registrySynopsis } : {}),
  ...(yearValue(values.publishedYear) === undefined && year !== undefined ? { publishedYear: year } : {}),
  ...(isBlank(values.publisher) && publisher !== undefined ? { publisher } : {}),
};
```

- `mismatch`: el usuario confirmó; se puede sustituir.
- `verified`: solo se completan vacíos.

### Candidato

```ts
export function applyCandidate(values, candidate) {
  return {
    ...values,
    ...(isBlank(values.title) ? { title: candidate.title } : {}),
    ...(trimAuthors(values.authors).length === 0 ? { authors: [...candidate.authors] } : {}),
    ...(yearValue(values.publishedYear) === undefined && candidate.publishedYear !== undefined
      ? { publishedYear: candidate.publishedYear }
      : {}),
    ...(isBlank(values.publisher) && candidate.publisher !== undefined ? { publisher: candidate.publisher } : {}),
    ...(isBlank(values.coverUrl) && candidate.coverUrl !== undefined ? { coverUrl: candidate.coverUrl } : {}),
  };
}
```

Nunca cambia el ISBN ni sobrescribe lo escrito.

## 7. Guardado: alta y edición

### Alta

`FormPage` llama a `createMutation.mutateAsync(values)` y devuelve `{ status: 'saved', book }`.
`BookForm` hace `reset()` y avisa a la página para navegar a la ficha con el aviso «Libro creado».

### Edición: `payload.ts`

```ts
export function toUpdateRequest(initialBook: Book, values: BookFormValues): BookUpdateRequest | null {
  const update: BookUpdateRequest = {};

  if (title !== null && title !== initialBook.title) update.title = title;
  if (JSON.stringify(authors) !== JSON.stringify(initialBook.authors)) update.authors = authors;
  if (synopsis !== (initialBook.synopsis ?? null)) update.synopsis = synopsis;
  if (publishedYear !== (initialBook.publishedYear ?? null)) update.publishedYear = publishedYear;

  const initialIsbn = initialBook.isbn13 ?? null;
  const nextIsbn = text(values.isbn);
  const initialReason = initialBook.noIsbnReason ?? null;
  const nextReason = values.noIsbnReason ?? null;

  if (nextIsbn !== initialIsbn) {
    if (nextIsbn === null) {
      update.isbn = null;
      if (nextReason) update.noIsbnReason = nextReason;
    } else {
      update.isbn = nextIsbn;
      if (initialReason) update.noIsbnReason = null;
    }
  } else if (nextReason !== initialReason && nextIsbn === null) {
    update.isbn = null;
    if (nextReason) update.noIsbnReason = nextReason;
  }

  return Object.keys(update).length > 0 ? update : null;
}
```

Reglas:

- Solo se envía lo modificado.
- `null` vacía un opcional.
- Si se quita el ISBN, se envía `isbn: null` **junto al motivo**, porque el esquema compartido no
  admite `noIsbnReason` sin esa marca.
- Si no hay cambios, devuelve `null` y no se hace `PATCH`.

### Errores de guardado

`mapSubmitError`:

- `validation_error`: mueve los `issues` a campos; si ninguno encaja, banner.
- `invalid_isbn` / `isbn_exists`: error junto al ISBN.
- `429`, `503`, red: banner con «Reintentar».
- Error desconocido: banner genérico.

Nunca se muestra el mensaje crudo del servidor.

## 8. Guardia de cambios sin guardar

### Hook

```ts
export function useUnsavedChanges(shouldBlock: boolean | (() => boolean)) {
  const blocker = useBlocker(shouldBlock);

  useBeforeUnload((event) => {
    const active = typeof shouldBlock === 'function' ? shouldBlock() : shouldBlock;
    if (!active) return;
    event.preventDefault();
    event.returnValue = '';
  }, { capture: true });

  return blocker;
}
```

- `useBlocker` cubre navegación interna (enlaces, atrás, `navigate`).
- `beforeunload` cubre recarga y cierre de pestaña.
- Solo funciona con router de datos (`createBrowserRouter` / `createMemoryRouter`).

### En `BookForm`

```ts
const dirty = hasUnsavedChanges(isDirty, noIsbn, initialNoIsbn);
const allowNavigationRef = useRef(false);
const blocker = useUnsavedChanges(() => dirty && !allowNavigationRef.current);
```

Al guardar:

```ts
reset();
allowNavigationRef.current = true;
try {
  onSaved?.(outcome.book);
} finally {
  allowNavigationRef.current = false;
}
```

Por qué el ref: `reset()` actualiza estado de React de forma asíncrona. Si se navega en el mismo
tick, el blocker registrado aún ve `dirty`. El ref cambia al instante y permite la salida.

### Confirmación en línea

```tsx
{blocker.state === 'blocked' ? (
  <section aria-labelledby="unsaved-changes-title">
    <h2 id="unsaved-changes-title">Tienes cambios sin guardar</h2>
    <p>Si sales ahora, se perderán los datos del formulario.</p>
    <Button variant="secondary" onClick={() => blocker.proceed()}>Salir sin guardar</Button>
    <Button ref={stayButtonRef} onClick={stayOnForm}>Seguir editando</Button>
  </section>
) : null}
```

- El foco va a «Seguir editando» (opción segura).
- Escape también se queda.
- Al quedarse, se intenta devolver el foco al origen.

## 9. `FormPage`: composición

`FormPage` decide entre alta y edición:

- En alta no pide ningún libro.
- En edición valida el id y carga la ficha; si no existe, muestra «Este libro no existe».
- Mientras carga, esqueletos.
- Si falla, `ErrorState` con reintento.
- `save` devuelve el libro guardado; `handleSaved` navega con el `flash` correcto.

La escritura vive en la página; el formulario solo valida, traduce errores y delega. Esa separación
evita mezclar HTTP con estado de campos.

## 10. Tests del formulario

| Archivo | Qué cubre |
| --- | --- |
| `form-values.test.ts` | valores iniciales, `hasUnsavedChanges`, issues |
| `payload.test.ts` | diff, `null`, ISBN y motivo |
| `registry-merge.test.ts` | `verified` completa vacíos; `mismatch` sustituye |
| `candidate-merge.test.ts` | candidato solo completa vacíos |
| `save-error.test.ts` | mapeo de errores a campos/banner |
| `use-isbn-check.test.ts` | payload, obsolescencia, mutación |
| `book-form.test.tsx` | campos, validación, autoría, sin ISBN, panel |
| `form-page.test.tsx` | alta, edición, 409, 503, guardia y `beforeunload` |

## 11. Verificación manual

1. Alta con ISBN válido: comprobar → `verified` → completar → guardar → ficha.
2. Alta con discrepancia: comprobar → `mismatch` → «Mantener los míos» → guardar.
3. Alta sin ISBN: activar interruptor → elegir motivo → guardar.
4. Editar título: guardar envía solo `{ title }`.
5. Cambiar ISBN: aparece aviso de descarte; al guardar se revalida.
6. Quitar ISBN sin motivo: no se guarda.
7. Intentar salir con cambios: aparece la guardia; «Seguir editando» conserva todo.
8. Recargar con cambios: el navegador pide confirmación.

## 12. Resumen

- El formulario usa el contrato compartido y el interruptor vive fuera de RHF.
- La comprobación es explícita, con snapshot y detección de obsolescencia.
- `verified` completa vacíos; `mismatch` solo sustituye con confirmación.
- El `PATCH` envía solo diferencias y usa `null` para vaciar.
- La guardia combina `useBlocker` y `beforeunload`, y se libera con un ref al guardar.
