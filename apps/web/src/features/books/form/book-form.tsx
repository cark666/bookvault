import { zodResolver } from '@hookform/resolvers/zod';
import { BOOK_MAX_SYNOPSIS_LENGTH } from '@bookvault/shared';
import type { Book, BookCreateRequest, IsbnCandidate } from '@bookvault/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm, type FieldErrors, type FieldPath, type Resolver } from 'react-hook-form';
import { Link } from 'react-router';

import { Button, buttonClassName } from '../../../components/ui/button';
import { Field } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { ApiError, messageForApiError } from '../../../lib/api-error';
import { useUnsavedChanges } from '../../../lib/use-unsaved-changes';
import { toSpanishMessage } from '../../../lib/validation-message';
import { isCheckStale, isbnCheckPayload, isbnSignature, useIsbnCheck } from '../use-isbn-check';
import { AuthorsField } from './authors-field';
import { applyCandidate } from './candidate-merge';
import {
  bookFormSchema,
  emptyFormValues,
  formValuesFromBook,
  hasUnsavedChanges,
  type BookFormValues,
} from './form-values';
import { IsbnCheckPanel } from './isbn-check-panel';
import { NoIsbnField } from './no-isbn-field';
import { applyRegistryDifferences } from './registry-merge';
import { mapSubmitError } from './save-error';
import styles from './book-form.module.css';

/**
 * `no_changes` permite al formulario avisar sin navegar ni inventar un estado;
 * `saved` devuelve el libro para que la página navegue después de limpiar el
 * formulario y no dispare la guardia de cambios sin guardar.
 */
export type SaveOutcome = { status: 'saved'; book: Book } | { status: 'no_changes' };

export interface BookFormProps {
  mode: 'create' | 'edit';
  initialBook?: Book;
  onSubmit?: (
    values: BookCreateRequest,
    raw: BookFormValues,
  ) => SaveOutcome | void | Promise<SaveOutcome | void>;
  onSaved?: (book: Book) => void;
  isSubmitting?: boolean;
}

function emptyToUndefined(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function yearToNumber(value: unknown): number | string | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value !== 'string' || value.trim() === '') {
    return undefined;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : value;
}

/** Primer error en el orden de registro, que coincide con el orden visual. */
function firstErrorPath(errors: FieldErrors<BookFormValues>): string | undefined {
  const [key] = Object.keys(errors);

  if (!key) {
    return undefined;
  }

  const value = (errors as Record<string, unknown>)[key];

  if (Array.isArray(value)) {
    const index = value.findIndex((item) => item != null);

    return index >= 0 ? `${key}.${index}` : key;
  }

  return key;
}

const baseResolver = zodResolver(bookFormSchema);

/**
 * RHF devuelve `null` en un grupo de radios sin selección y el contrato espera
 * `undefined`. Se normaliza antes de validar sin duplicar ninguna regla.
 */
const formResolver: Resolver<BookFormValues, unknown, BookCreateRequest> = (
  values,
  context,
  options,
) => baseResolver({ ...values, noIsbnReason: values.noIsbnReason ?? undefined }, context, options);

/**
 * Formulario de alta y edición. Valida con el esquema compartido, traduce los
 * errores del servidor a campos o a un aviso con reintento y deja la escritura
 * en `onSubmit`, que decide si hay algo que guardar.
 */
export function BookForm({
  mode,
  initialBook,
  onSubmit,
  onSaved,
  isSubmitting = false,
}: BookFormProps) {
  const initialNoIsbn = initialBook ? !initialBook.isbn13 : false;
  const [noIsbn, setNoIsbn] = useState(initialNoIsbn);
  const [checkAttempted, setCheckAttempted] = useState(false);
  const [submitError, setSubmitError] = useState<{
    message: string;
    retryable: boolean;
  } | null>(null);
  const [noChanges, setNoChanges] = useState(false);
  const isbnCheck = useIsbnCheck();
  const allowNavigationRef = useRef(false);
  const blockedOriginRef = useRef<HTMLElement | null>(null);
  const stayButtonRef = useRef<HTMLButtonElement>(null);

  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    setFocus,
    setError,
    clearErrors,
    watch,
    reset,
    formState: { errors, isDirty },
  } = useForm<BookFormValues, unknown, BookCreateRequest>({
    resolver: formResolver,
    defaultValues: initialBook ? formValuesFromBook(initialBook) : emptyFormValues(),
  });

  const dirty = hasUnsavedChanges(isDirty, noIsbn, initialNoIsbn);
  const shouldBlockNavigation = useCallback(
    () => dirty && !allowNavigationRef.current,
    [dirty],
  );
  const blocker = useUnsavedChanges(shouldBlockNavigation);

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      return;
    }

    const active = document.activeElement;

    blockedOriginRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    stayButtonRef.current?.focus();
  }, [blocker.state]);

  const stayOnForm = () => {
    if (blocker.state !== 'blocked') {
      return;
    }

    const origin = blockedOriginRef.current;
    blockedOriginRef.current = null;
    blocker.reset();

    if (origin?.isConnected) {
      origin.focus();
    }
  };

  const currentValues = watch();
  const synopsisLength = (currentValues.synopsis ?? '').length;
  const snapshotMatchesIsbn =
    isbnCheck.snapshot !== null &&
    isbnSignature(isbnCheck.snapshot.isbn) === isbnSignature(currentValues.isbn);
  const invalidIsbnError =
    isbnCheck.error instanceof ApiError &&
    isbnCheck.error.code === 'invalid_isbn' &&
    snapshotMatchesIsbn
      ? messageForApiError(isbnCheck.error)
      : undefined;
  const checkError =
    isbnCheck.error instanceof ApiError &&
    isbnCheck.error.code === 'invalid_isbn' &&
    !snapshotMatchesIsbn
      ? null
      : isbnCheck.error;
  const isStale = isbnCheck.snapshot !== null && isCheckStale(isbnCheck.snapshot, currentValues);
  const missingCheckIsbn =
    checkAttempted && (currentValues.isbn ?? '').trim() === ''
      ? 'Indica un ISBN para comprobarlo.'
      : undefined;
  const missingCheckTitle =
    checkAttempted && (currentValues.title ?? '').trim() === ''
      ? 'Indica un título para comprobar el ISBN.'
      : undefined;
  const isbnError =
    toSpanishMessage(errors.isbn?.message) ??
    missingCheckIsbn ??
    invalidIsbnError ??
    (!noIsbn && errors.noIsbnReason?.message
      ? 'Indica un ISBN o marca que no tiene ISBN.'
      : undefined);
  const titleError = toSpanishMessage(errors.title?.message) ?? missingCheckTitle;
  const reasonError = noIsbn ? toSpanishMessage(errors.noIsbnReason?.message) : undefined;
  const initialIsbn = initialBook?.isbn13 ? isbnSignature(initialBook.isbn13) : null;
  const showDiscardNotice =
    mode === 'edit' &&
    initialIsbn !== null &&
    initialIsbn !== isbnSignature(currentValues.isbn);

  const handleToggleNoIsbn = (checked: boolean) => {
    setNoIsbn(checked);

    if (checked) {
      setValue('isbn', '');
      clearErrors('isbn');
    } else {
      setValue('noIsbnReason', undefined);
      clearErrors('noIsbnReason');
    }
  };

  const handleCheck = async () => {
    if (isbnCheck.isChecking) {
      return;
    }

    const values = getValues();
    const request = isbnCheckPayload(values);

    if (!request) {
      setCheckAttempted(true);
      setFocus((values.isbn ?? '').trim() === '' ? 'isbn' : 'title');
      return;
    }

    setCheckAttempted(false);

    try {
      await isbnCheck.check(request);
    } catch {
      // El panel muestra el error y el formulario conserva lo escrito.
    }
  };

  /** Aplica el resultado solo en los campos que cambian, sin marcar el resto. */
  const applyMergedValues = (next: BookFormValues) => {
    const values = getValues();

    if ((next.title ?? '') !== (values.title ?? '')) {
      setValue('title', next.title ?? '', { shouldDirty: true });
    }

    if (JSON.stringify(next.authors ?? []) !== JSON.stringify(values.authors ?? [])) {
      setValue('authors', [...(next.authors ?? [])], { shouldDirty: true });
    }

    if ((next.synopsis ?? '') !== (values.synopsis ?? '')) {
      setValue('synopsis', next.synopsis ?? '', { shouldDirty: true });
    }

    if (String(next.publishedYear ?? '') !== String(values.publishedYear ?? '')) {
      setValue('publishedYear', next.publishedYear, { shouldDirty: true });
    }

    if ((next.publisher ?? '') !== (values.publisher ?? '')) {
      setValue('publisher', next.publisher ?? '', { shouldDirty: true });
    }

    if ((next.coverUrl ?? '') !== (values.coverUrl ?? '')) {
      setValue('coverUrl', next.coverUrl ?? '', { shouldDirty: true });
    }
  };

  const handleUseRegistry = () => {
    const response = isbnCheck.response;

    if (
      !response ||
      response.status === 'not_found' ||
      response.status === 'no_isbn' ||
      isStale ||
      isbnCheck.isChecking
    ) {
      return;
    }

    applyMergedValues(applyRegistryDifferences(getValues(), response));
    isbnCheck.reset();
  };

  const handleKeepMine = () => {
    isbnCheck.reset();
  };

  const handleSelectCandidate = (candidate: IsbnCandidate) => {
    if (isStale) {
      return;
    }

    applyMergedValues(applyCandidate(getValues(), candidate));
    isbnCheck.reset();
  };

  const handleValid = async (values: BookCreateRequest) => {
    // Un ISBN invalidado por la comprobación no se puede guardar hasta corregirlo.
    if (invalidIsbnError) {
      setFocus('isbn');
      return;
    }

    if (isbnCheck.isChecking) {
      return;
    }

    setSubmitError(null);
    setNoChanges(false);

    try {
      const outcome = await onSubmit?.(values, getValues());

      if (outcome?.status === 'no_changes') {
        setNoChanges(true);
        return;
      }

      if (outcome?.status === 'saved') {
        // Limpiar antes de navegar evita que la guardia bloquee la salida.
        reset();
        allowNavigationRef.current = true;

        try {
          onSaved?.(outcome.book);
        } finally {
          allowNavigationRef.current = false;
        }
      }
    } catch (error) {
      const mapped = mapSubmitError(error);
      const [firstIssue] = mapped.issues;

      for (const issue of mapped.issues) {
        setError(issue.path as FieldPath<BookFormValues>, {
          type: 'server',
          message: issue.message,
        });
      }

      if (firstIssue) {
        setFocus(firstIssue.path as FieldPath<BookFormValues>);
      }

      if (mapped.banner) {
        setSubmitError({ message: mapped.banner, retryable: mapped.retryable });
      }
    }
  };

  const handleInvalid = (formErrors: FieldErrors<BookFormValues>) => {
    const path = firstErrorPath(formErrors);

    if (path) {
      setFocus(path as FieldPath<BookFormValues>);
    }
  };

  return (
    <form className={styles.form} noValidate onSubmit={handleSubmit(handleValid, handleInvalid)}>
      {!noIsbn ? (
        <div className={styles.isbnGroup}>
          <Field
            id="book-isbn"
            label="ISBN"
            help="La comprobación es de mejor esfuerzo contra registros públicos; no existe una base oficial universal."
            error={isbnError}
          >
            {(controlProps) => (
              <Input
                {...register('isbn')}
                {...controlProps}
                inputMode="numeric"
                autoComplete="off"
              />
            )}
          </Field>
          <IsbnCheckPanel
            response={isbnCheck.response}
            error={checkError}
            isChecking={isbnCheck.isChecking}
            isStale={isStale}
            onCheck={() => {
              void handleCheck();
            }}
            onUseRegistry={handleUseRegistry}
            onKeepMine={handleKeepMine}
            onSelectCandidate={handleSelectCandidate}
          />
        </div>
      ) : null}

      {showDiscardNotice ? (
        <p className={styles.notice} role="status">
          Al cambiar o quitar el ISBN se descartarán los datos del registro anterior; se volverá a
          comprobar al guardar.
        </p>
      ) : null}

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

      <AuthorsField control={control} register={register} setValue={setValue} errors={errors} />

      <div className={styles.row}>
        <Field id="book-year" label="Año" error={toSpanishMessage(errors.publishedYear?.message)}>
          {(controlProps) => (
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={3000}
              {...register('publishedYear', { setValueAs: yearToNumber })}
              {...controlProps}
            />
          )}
        </Field>
        <Field
          id="book-publisher"
          label="Editorial"
          error={toSpanishMessage(errors.publisher?.message)}
        >
          {(controlProps) => (
            <Input {...register('publisher')} {...controlProps} autoComplete="off" />
          )}
        </Field>
      </div>

      <Field
        id="book-cover"
        label="Portada"
        help="Dirección https de la imagen. Déjala vacía si no hay."
        error={toSpanishMessage(errors.coverUrl?.message)}
      >
        {(controlProps) => (
          <Input
            type="url"
            placeholder="https://…"
            {...register('coverUrl', { setValueAs: emptyToUndefined })}
            {...controlProps}
          />
        )}
      </Field>

      <div className={styles.synopsis}>
        <Field
          id="book-synopsis"
          label="Sinopsis"
          help="Se guarda como texto plano; los saltos de párrafo se conservan."
          error={toSpanishMessage(errors.synopsis?.message)}
        >
          {(controlProps) => (
            <Textarea
              rows={8}
              maxLength={BOOK_MAX_SYNOPSIS_LENGTH}
              {...register('synopsis')}
              {...controlProps}
            />
          )}
        </Field>
        <p className={styles.counter} aria-label="Caracteres de sinopsis">
          {synopsisLength} / {BOOK_MAX_SYNOPSIS_LENGTH}
        </p>
      </div>

      <NoIsbnField
        checked={noIsbn}
        onToggle={handleToggleNoIsbn}
        register={register}
        error={reasonError}
      />

      {submitError ? (
        <div className={styles.banner} role="alert">
          <p className={styles.bannerText}>{submitError.message}</p>
          {submitError.retryable ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                void handleSubmit(handleValid, handleInvalid)();
              }}
            >
              Reintentar
            </Button>
          ) : null}
        </div>
      ) : null}
      {noChanges ? (
        <p className={styles.notice} role="status">
          No hay cambios que guardar.
        </p>
      ) : null}

      {blocker.state === 'blocked' ? (
        <section
          className={styles.unsaved}
          aria-labelledby="unsaved-changes-title"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              stayOnForm();
            }
          }}
        >
          <h2 id="unsaved-changes-title" className={styles.unsavedTitle}>
            Tienes cambios sin guardar
          </h2>
          <p className={styles.unsavedText}>
            Si sales ahora, se perderán los datos del formulario.
          </p>
          <div className={styles.unsavedActions}>
            <Button variant="secondary" onClick={() => blocker.proceed()}>
              Salir sin guardar
            </Button>
            <Button ref={stayButtonRef} onClick={stayOnForm}>
              Seguir editando
            </Button>
          </div>
        </section>
      ) : null}

      <div className={styles.actions}>
        {onSubmit ? (
          <Button
            type="submit"
            disabled={isSubmitting || isbnCheck.isChecking}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? 'Guardando…' : mode === 'edit' ? 'Guardar cambios' : 'Guardar libro'}
          </Button>
        ) : null}
        <Link
          to={initialBook ? `/books/${initialBook.id}` : '/'}
          className={buttonClassName('ghost')}
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
