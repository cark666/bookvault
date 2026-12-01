import { zodResolver } from '@hookform/resolvers/zod';
import { BOOK_MAX_SYNOPSIS_LENGTH } from '@bookvault/shared';
import type { Book, BookCreateRequest } from '@bookvault/shared';
import { useState } from 'react';
import { useForm, type FieldErrors, type FieldPath, type Resolver } from 'react-hook-form';
import { Link } from 'react-router';

import { Button, buttonClassName } from '../../../components/ui/button';
import { Field } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { toSpanishMessage } from '../../../lib/validation-message';
import { AuthorsField } from './authors-field';
import {
  bookFormSchema,
  emptyFormValues,
  formValuesFromBook,
  type BookFormValues,
} from './form-values';
import { NoIsbnField } from './no-isbn-field';
import styles from './book-form.module.css';

export interface BookFormProps {
  mode: 'create' | 'edit';
  initialBook?: Book;
  onSubmit?: (values: BookCreateRequest, raw: BookFormValues) => void | Promise<void>;
  isSubmitting?: boolean;
}

function emptyToUndefined(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function yearToNumber(value: unknown): number | string | undefined {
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
 * Formulario de alta y edición. Valida con el esquema compartido y deja el
 * guardado fuera hasta la tarea T8; `onSubmit` recibe el cuerpo transformado y
 * los valores crudos (necesarios para calcular el PATCH).
 */
export function BookForm({ mode, initialBook, onSubmit, isSubmitting = false }: BookFormProps) {
  const [noIsbn, setNoIsbn] = useState(initialBook ? !initialBook.isbn13 : false);

  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    setFocus,
    clearErrors,
    watch,
    formState: { errors },
  } = useForm<BookFormValues, unknown, BookCreateRequest>({
    resolver: formResolver,
    defaultValues: initialBook ? formValuesFromBook(initialBook) : emptyFormValues(),
  });

  const synopsisLength = (watch('synopsis') ?? '').length;
  const isbnError = errors.isbn?.message
    ? toSpanishMessage(errors.isbn.message)
    : !noIsbn && errors.noIsbnReason?.message
      ? 'Indica un ISBN o marca que no tiene ISBN.'
      : undefined;
  const reasonError = noIsbn ? toSpanishMessage(errors.noIsbnReason?.message) : undefined;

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

  const handleValid = (values: BookCreateRequest) => {
    void onSubmit?.(values, getValues());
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
        <Field
          id="book-isbn"
          label="ISBN"
          help="La comprobación es de mejor esfuerzo contra registros públicos; no existe una base oficial universal."
          error={isbnError}
        >
          {(controlProps) => (
            <Input {...register('isbn')} {...controlProps} inputMode="numeric" autoComplete="off" />
          )}
        </Field>
      ) : null}

      <Field id="book-title" label="Título" error={toSpanishMessage(errors.title?.message)}>
        {(controlProps) => <Input {...register('title')} {...controlProps} autoComplete="off" />}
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

      <div className={styles.actions}>
        {onSubmit ? (
          <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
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
