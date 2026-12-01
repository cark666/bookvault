import type { BookSummary } from '@bookvault/shared';
import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { buttonClassName } from '../../../components/ui/button';
import { ApiError, messageForApiError } from '../../../lib/api-error';
import { useDeleteBook } from '../use-books';
import styles from './delete-book-action.module.css';

export interface DeleteBookActionProps {
  book: BookSummary;
  onDeleted: (book: BookSummary) => void;
}

/** Borrado con confirmación en línea, sin modales ni `window.confirm`. */
export function DeleteBookAction({ book, onDeleted }: DeleteBookActionProps) {
  const [confirming, setConfirming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);
  const mutation = useDeleteBook();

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

  const cancel = () => {
    restoreFocusRef.current = true;
    setConfirming(false);
    setErrorMessage(null);
  };

  const confirm = () => {
    setErrorMessage(null);
    mutation.mutate(book.id, {
      onSuccess: () => {
        setConfirming(false);
        onDeleted(book);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'book_not_found') {
          setConfirming(false);
          onDeleted(book);
          return;
        }

        setErrorMessage(messageForApiError(error));
      },
    });
  };

  if (!confirming) {
    return (
      <button
        ref={deleteButtonRef}
        type="button"
        className={buttonClassName('ghost', styles.iconButton)}
        aria-label={`Eliminar ${book.title}`}
        onClick={(event) => {
          event.stopPropagation();
          setErrorMessage(null);
          setConfirming(true);
        }}
      >
        <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
    );
  }

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-label={`Confirmar eliminación de ${book.title}`}
      onClick={(event) => event.stopPropagation()}
    >
      <span className={styles.question}>¿Eliminar?</span>
      <button
        ref={confirmButtonRef}
        type="button"
        className={buttonClassName('secondary')}
        onClick={confirm}
        disabled={mutation.isPending}
        aria-busy={mutation.isPending}
      >
        {mutation.isPending ? 'Eliminando…' : 'Confirmar eliminación'}
      </button>
      <button
        type="button"
        className={buttonClassName('ghost')}
        onClick={cancel}
        disabled={mutation.isPending}
      >
        Cancelar
      </button>
      {errorMessage ? <span className={styles.error}>{errorMessage}</span> : null}
    </div>
  );
}
