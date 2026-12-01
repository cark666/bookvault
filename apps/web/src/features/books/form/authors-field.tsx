import { BOOK_MAX_AUTHORS } from '@bookvault/shared';
import { Trash2 } from 'lucide-react';
import {
  useWatch,
  type Control,
  type FieldErrors,
  type FieldPath,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form';

import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { toSpanishMessage } from '../../../lib/validation-message';
import type { BookFormValues } from './form-values';
import styles from './authors-field.module.css';

export interface AuthorsFieldProps {
  control: Control<BookFormValues>;
  register: UseFormRegister<BookFormValues>;
  setValue: UseFormSetValue<BookFormValues>;
  errors: FieldErrors<BookFormValues>;
}

/**
 * Lista editable de autoría (0–20). Se gestiona el array con `setValue`
 * porque `useFieldArray` no admite arrays de primitivas en sus tipos.
 */
export function AuthorsField({ control, register, setValue, errors }: AuthorsFieldProps) {
  const authors = useWatch({ control, name: 'authors' }) ?? [];

  const addAuthor = () => {
    setValue('authors', [...authors, ''], { shouldDirty: true });
  };

  const removeAuthor = (index: number) => {
    setValue(
      'authors',
      authors.filter((_, position) => position !== index),
      { shouldDirty: true },
    );
  };

  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Autoría</legend>
      {authors.length === 0 ? <p className={styles.empty}>Sin autoría.</p> : null}
      <ul className={styles.list}>
        {authors.map((author, index) => {
          const error = toSpanishMessage(errors.authors?.[index]?.message);
          const inputId = `book-author-${index}`;

          return (
            <li key={index} className={styles.item}>
              <div className={styles.row}>
                <label className="sr-only" htmlFor={inputId}>
                  Autoría {index + 1}
                </label>
                <Input
                  id={inputId}
                  className={styles.input}
                  placeholder="Nombre y apellidos"
                  value={author}
                  aria-invalid={Boolean(error)}
                  {...register(`authors.${index}` as FieldPath<BookFormValues>)}
                />
                <Button
                  variant="ghost"
                  className={styles.remove}
                  aria-label={`Quitar autoría ${index + 1}`}
                  onClick={() => removeAuthor(index)}
                >
                  <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                </Button>
              </div>
              {error ? <p className={styles.error}>{error}</p> : null}
            </li>
          );
        })}
      </ul>
      {authors.length < BOOK_MAX_AUTHORS ? (
        <Button variant="secondary" className={styles.add} onClick={addAuthor}>
          Añadir autoría
        </Button>
      ) : null}
    </fieldset>
  );
}
